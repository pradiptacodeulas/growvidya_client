import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { Alert, Button, Col, Collapse, Form, InputGroup, Row, Spinner } from 'react-bootstrap';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  DEFAULT_BRANCH_LOCATION,
  RADIUS_MIN,
  RADIUS_MAX,
  ACCURACY_MIN,
  ACCURACY_MAX,
  hasCoordinates,
  parseWorkingDays,
} from './branchLocation.util';
import './BranchLocationPicker.css';

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const MAP_ID = 'DEMO_MAP_ID';
const FALLBACK_CENTER = { lat: 20.5937, lng: 78.9629 }; // India
const FALLBACK_ZOOM = 5;
const PIN_ZOOM = 17;
const BRAND_COLOR = '#0d6efd';

const WEEK_DAYS = [
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
  { id: 7, label: 'Sun' },
];

const round7 = (n) => Math.round(Number(n) * 1e7) / 1e7;

/**
 * Geofence radius overlay drawn with google.maps.Circle on the current map.
 */
const RadiusCircle = ({ center, radius }) => {
  const map = useMap();
  const circleRef = useRef(null);

  useEffect(() => {
    if (!map || !window.google?.maps) return undefined;
    const circle = new window.google.maps.Circle({
      map,
      clickable: false,
      strokeColor: BRAND_COLOR,
      strokeOpacity: 0.9,
      strokeWeight: 2,
      fillColor: BRAND_COLOR,
      fillOpacity: 0.15,
    });
    circleRef.current = circle;
    return () => {
      circle.setMap(null);
      circleRef.current = null;
    };
  }, [map]);

  const lat = center?.lat;
  const lng = center?.lng;
  useEffect(() => {
    const circle = circleRef.current;
    if (!circle) return;
    if (lat === undefined || lat === null || lng === undefined || lng === null) {
      circle.setVisible(false);
      return;
    }
    circle.setCenter({ lat, lng });
    circle.setRadius(Math.max(0, Number(radius) || 0));
    circle.setVisible(true);
  }, [map, lat, lng, radius]);

  return null;
};

/**
 * Pans / zooms the map whenever a new pan target is requested.
 */
const MapPanController = ({ target }) => {
  const map = useMap();
  useEffect(() => {
    if (!map || !target) return;
    if (target.bounds) {
      map.fitBounds(target.bounds);
      return;
    }
    map.panTo({ lat: target.lat, lng: target.lng });
    if (target.zoom && (map.getZoom() || 0) < target.zoom) {
      map.setZoom(target.zoom);
    }
  }, [map, target]);
  return null;
};

/**
 * Places search box. Prefers the new PlaceAutocompleteElement (Places API New)
 * and falls back to the legacy google.maps.places.Autocomplete widget.
 */
const PlaceSearchBox = ({ onPlaceSelected, disabled }) => {
  const places = useMapsLibrary('places');
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const callbackRef = useRef(onPlaceSelected);

  useEffect(() => {
    callbackRef.current = onPlaceSelected;
  }, [onPlaceSelected]);

  const useElement = !!places?.PlaceAutocompleteElement;

  // New PlaceAutocompleteElement
  useEffect(() => {
    if (!places || !useElement || !containerRef.current) return undefined;
    let element;
    try {
      element = new places.PlaceAutocompleteElement({});
    } catch (err) {
      console.error('Failed to init PlaceAutocompleteElement:', err);
      return undefined;
    }
    element.setAttribute('placeholder', 'Search campus address or landmark...');

    const emitPlace = async (place) => {
      if (!place) return;
      try {
        await place.fetchFields({ fields: ['displayName', 'formattedAddress', 'location'] });
        if (!place.location) return;
        callbackRef.current?.({
          lat: place.location.lat(),
          lng: place.location.lng(),
          address: place.formattedAddress || place.displayName || '',
        });
      } catch (err) {
        console.error('Failed to fetch place details:', err);
      }
    };
    // Current event name
    const handleSelect = (ev) => emitPlace(ev?.placePrediction?.toPlace?.());
    // Older (beta) event name
    const handleLegacySelect = (ev) => emitPlace(ev?.place);

    element.addEventListener('gmp-select', handleSelect);
    element.addEventListener('gmp-placeselect', handleLegacySelect);
    containerRef.current.appendChild(element);

    return () => {
      element.removeEventListener('gmp-select', handleSelect);
      element.removeEventListener('gmp-placeselect', handleLegacySelect);
      element.remove();
    };
  }, [places, useElement]);

  // Legacy Autocomplete widget fallback
  useEffect(() => {
    if (!places || useElement || !inputRef.current || !places.Autocomplete) return undefined;
    const autocomplete = new places.Autocomplete(inputRef.current, {
      fields: ['formatted_address', 'geometry', 'name'],
    });
    const listener = autocomplete.addListener('place_changed', () => {
      const place = autocomplete.getPlace();
      const loc = place?.geometry?.location;
      if (!loc) return;
      callbackRef.current?.({
        lat: loc.lat(),
        lng: loc.lng(),
        address: place.formatted_address || place.name || '',
      });
    });
    return () => {
      listener.remove();
      window.google?.maps?.event?.clearInstanceListeners(autocomplete);
    };
  }, [places, useElement]);

  return (
    <div className={`branch-loc-search mb-2 ${disabled ? 'branch-loc-disabled' : ''}`}>
      {useElement ? (
        <div ref={containerRef} />
      ) : (
        <input
          ref={inputRef}
          type="text"
          className="form-control"
          placeholder={places ? 'Search campus address or landmark...' : 'Loading search...'}
          disabled={disabled || !places}
          onKeyDown={(e) => {
            // Prevent the enclosing form from submitting while picking a suggestion
            if (e.key === 'Enter') e.preventDefault();
          }}
        />
      )}
    </div>
  );
};

/**
 * Search box + map + marker + radius circle. Must be rendered inside <APIProvider>.
 */
const MapSection = ({
  value,
  disabled,
  panTarget,
  initialAddressHint,
  onPick,
  onPlaceSelected,
  onCenterRequest,
  geoApiRef,
}) => {
  const geocoding = useMapsLibrary('geocoding');
  const lastHintRef = useRef('');
  const reqSeqRef = useRef(0);

  const hasPin = hasCoordinates(value);
  const position = hasPin ? { lat: Number(value.latitude), lng: Number(value.longitude) } : null;

  // Expose reverse geocoding to the parent (used by "Use my current location" / manual entry)
  useEffect(() => {
    if (!geoApiRef) return undefined;
    geoApiRef.current.reverseGeocode = async (lat, lng) => {
      if (!geocoding) return null;
      const seq = ++reqSeqRef.current;
      try {
        const geocoder = new geocoding.Geocoder();
        const { results } = await geocoder.geocode({ location: { lat, lng } });
        if (seq !== reqSeqRef.current) return null; // a newer request superseded this one
        return results?.[0]?.formatted_address || null;
      } catch (err) {
        console.error('Reverse geocoding failed:', err);
        return null;
      }
    };
    const api = geoApiRef.current;
    return () => {
      api.reverseGeocode = null;
    };
  }, [geocoding, geoApiRef]);

  // Center the map from the address hint while no pin is set yet (debounced)
  useEffect(() => {
    const hint = initialAddressHint?.trim();
    if (!geocoding || hasPin || !hint || lastHintRef.current === hint) return undefined;
    const timer = setTimeout(() => {
      lastHintRef.current = hint;
      const geocoder = new geocoding.Geocoder();
      geocoder
        .geocode({ address: hint })
        .then(({ results }) => {
          const geometry = results?.[0]?.geometry;
          if (!geometry?.location) return;
          onCenterRequest({
            lat: geometry.location.lat(),
            lng: geometry.location.lng(),
            bounds: geometry.viewport || null,
          });
        })
        .catch(() => {
          /* ignore – keep the current center */
        });
    }, 700);
    return () => clearTimeout(timer);
  }, [geocoding, hasPin, initialAddressHint, onCenterRequest]);

  const handleMapClick = (ev) => {
    if (disabled) return;
    const latLng = ev?.detail?.latLng;
    if (!latLng) return;
    onPick(latLng.lat, latLng.lng);
  };

  const handleDragEnd = (ev) => {
    if (disabled || !ev?.latLng) return;
    onPick(ev.latLng.lat(), ev.latLng.lng());
  };

  return (
    <>
      <PlaceSearchBox onPlaceSelected={onPlaceSelected} disabled={disabled} />
      <div className="branch-loc-map">
        <GoogleMap
          mapId={MAP_ID}
          defaultCenter={position || FALLBACK_CENTER}
          defaultZoom={position ? PIN_ZOOM : FALLBACK_ZOOM}
          gestureHandling="greedy"
          clickableIcons={false}
          streetViewControl={false}
          mapTypeControl={false}
          fullscreenControl={true}
          onClick={handleMapClick}
          style={{ width: '100%', height: '100%' }}
        >
          {position && (
            <AdvancedMarker
              position={position}
              draggable={!disabled}
              onDragEnd={handleDragEnd}
              title="Campus attendance point"
            >
              <Pin background={BRAND_COLOR} borderColor="#3730A3" glyphColor="#ffffff" />
            </AdvancedMarker>
          )}
          <RadiusCircle center={position} radius={value.attendance_radius_m} />
          <MapPanController target={panTarget} />
        </GoogleMap>
      </div>
      <div className="small text-muted mt-1">
        Click on the map or drag the pin to set the exact attendance point.
      </div>
    </>
  );
};

/**
 * Reusable branch attendance-location picker (geofence for Teacher App self check-in).
 *
 * Props:
 *  - value: { latitude, longitude, geo_address, attendance_radius_m, gps_max_accuracy_m,
 *             late_after, working_days, geo_attendance_enabled }
 *  - onChange(newValue)
 *  - disabled
 *  - initialAddressHint: address string geocoded for the initial map center when no pin exists
 */
const BranchLocationPicker = ({ value, onChange, disabled = false, initialAddressHint = '' }) => {
  const current = { ...DEFAULT_BRANCH_LOCATION, ...(value || {}) };

  // Keep latest value in a ref so async callbacks (geocoding) never merge into stale state
  const valueRef = useRef(current);
  useLayoutEffect(() => {
    valueRef.current = { ...DEFAULT_BRANCH_LOCATION, ...(value || {}) };
  }, [value]);

  const geoApiRef = useRef({ reverseGeocode: null });
  const [panTarget, setPanTarget] = useState(null);
  const [manualEntry, setManualEntry] = useState(false);
  const [mapsLoadError, setMapsLoadError] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState('');

  const mapsAvailable = !!GOOGLE_MAPS_API_KEY && !mapsLoadError;
  const showManualInputs = manualEntry || !mapsAvailable;

  const update = useCallback(
    (patch) => {
      const next = { ...valueRef.current, ...patch };
      valueRef.current = next;
      onChange?.(next);
    },
    [onChange]
  );

  const requestCenter = useCallback((target) => {
    setPanTarget({ ...target, key: Date.now() });
  }, []);

  const fillAddress = useCallback(
    async (lat, lng) => {
      const fn = geoApiRef.current.reverseGeocode;
      if (!fn) return;
      const address = await fn(lat, lng);
      if (address) update({ geo_address: address });
    },
    [update]
  );

  const handlePick = useCallback(
    (lat, lng) => {
      const la = round7(lat);
      const ln = round7(lng);
      update({ latitude: la, longitude: ln });
      fillAddress(la, ln);
    },
    [update, fillAddress]
  );

  const handlePlaceSelected = useCallback(
    ({ lat, lng, address }) => {
      const la = round7(lat);
      const ln = round7(lng);
      update({ latitude: la, longitude: ln, geo_address: address || valueRef.current.geo_address });
      requestCenter({ lat: la, lng: ln, zoom: PIN_ZOOM });
    },
    [update, requestCenter]
  );

  const handleUseCurrentLocation = () => {
    setLocateError('');
    if (!navigator.geolocation) {
      setLocateError('Geolocation is not supported by this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const la = round7(pos.coords.latitude);
        const ln = round7(pos.coords.longitude);
        update({ latitude: la, longitude: ln });
        requestCenter({ lat: la, lng: ln, zoom: PIN_ZOOM });
        fillAddress(la, ln);
      },
      (err) => {
        setLocating(false);
        setLocateError(
          err?.code === 1
            ? 'Location permission denied. Please allow location access in your browser.'
            : 'Unable to fetch your current location.'
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleManualCoordChange = (field, raw) => {
    update({ [field]: raw === '' ? null : Number(raw) });
  };

  const handleManualCoordBlur = () => {
    const v = valueRef.current;
    if (hasCoordinates(v)) {
      requestCenter({ lat: Number(v.latitude), lng: Number(v.longitude), zoom: PIN_ZOOM });
    }
  };

  const selectedDays = parseWorkingDays(current.working_days);
  const toggleDay = (dayId) => {
    const set = new Set(selectedDays);
    if (set.has(dayId)) {
      if (set.size === 1) return; // at least one working day
      set.delete(dayId);
    } else {
      set.add(dayId);
    }
    update({ working_days: Array.from(set).sort((a, b) => a - b).join(',') });
  };

  const radiusNum = Number(current.attendance_radius_m) || DEFAULT_BRANCH_LOCATION.attendance_radius_m;
  const enabled = Number(current.geo_attendance_enabled) === 1;
  const hasPin = hasCoordinates(current);

  return (
    <div className="branch-location-picker">
      {/* Always-visible Attendance Timing & Working Days (applies to Machine, App & Auto-Absent) */}
      <Row className="g-3 mb-3">
        <Col xs={12} md={6}>
          <Form.Label className="fw-semibold d-flex align-items-center justify-content-between">
            <span>Teacher Late After</span>
            <span className="text-muted small">Optional</span>
          </Form.Label>
          <InputGroup>
            <Form.Control
              type="time"
              value={String(current.late_after || '').slice(0, 5)}
              disabled={disabled}
              onChange={(e) => update({ late_after: e.target.value })}
            />
            {current.late_after && (
              <Button
                type="button"
                variant="outline-secondary"
                disabled={disabled}
                onClick={() => update({ late_after: '' })}
                title="Clear teacher late cutoff"
              >
                Clear
              </Button>
            )}
          </InputGroup>
          <div className="small text-muted mt-1">
            Leave blank to disable late marking for teachers (all check-ins will be Present).
          </div>
        </Col>

        <Col xs={12} md={6}>
          <Form.Label className="fw-semibold d-flex align-items-center justify-content-between">
            <span>Staff Late After</span>
            <span className="text-muted small">Optional</span>
          </Form.Label>
          <InputGroup>
            <Form.Control
              type="time"
              value={String(current.staff_late_after || '').slice(0, 5)}
              disabled={disabled}
              onChange={(e) => update({ staff_late_after: e.target.value })}
            />
            {current.staff_late_after && (
              <Button
                type="button"
                variant="outline-secondary"
                disabled={disabled}
                onClick={() => update({ staff_late_after: '' })}
                title="Clear staff late cutoff"
              >
                Clear
              </Button>
            )}
          </InputGroup>
          <div className="small text-muted mt-1">
            Leave blank to disable late marking for staff. Students are always Present or Absent.
          </div>
        </Col>

        <Col xs={12}>
          <Form.Label className="fw-semibold">
            Working Days <span className="text-danger">*</span>
          </Form.Label>
          <div className="d-flex flex-wrap gap-1">
            {WEEK_DAYS.map((d) => {
              const active = selectedDays.includes(d.id);
              return (
                <Button
                  key={d.id}
                  type="button"
                  size="sm"
                  variant={active ? 'primary' : 'outline-secondary'}
                  className="branch-loc-day-chip"
                  disabled={disabled}
                  aria-pressed={active}
                  onClick={() => toggleDay(d.id)}
                >
                  {d.label}
                </Button>
              );
            })}
          </div>
          <div className="small text-muted mt-1">
            Used for Teacher App self check-in and automatic end-of-day absent marking (holidays &amp; off-days are skipped).
          </div>
        </Col>
      </Row>

      <div className="border-top pt-3">
        <Form.Check
          type="switch"
          id="geo_attendance_enabled"
          aria-controls="branch-location-setup"
          aria-expanded={enabled}
          checked={enabled}
          disabled={disabled}
          onChange={(e) => update({ geo_attendance_enabled: e.target.checked ? 1 : 0 })}
          label="Enable attendance location (Teacher App GPS)"
        />
      </div>

      <Collapse in={enabled} mountOnEnter unmountOnExit>
        <div id="branch-location-setup">
          <div className="pt-3">
            <Row className="g-3">
        <Col xs={12} lg={7}>
          {!GOOGLE_MAPS_API_KEY && (
            <Alert variant="warning" className="py-2 px-3 small mb-2">
              Google Maps is not configured (<code>VITE_GOOGLE_MAPS_API_KEY</code> missing). You can still enter
              latitude / longitude manually or use your current location.
            </Alert>
          )}
          {GOOGLE_MAPS_API_KEY && mapsLoadError && (
            <Alert variant="warning" className="py-2 px-3 small mb-2">
              Google Maps failed to load. Please enter latitude / longitude manually.
            </Alert>
          )}

          {mapsAvailable && (
            <APIProvider apiKey={GOOGLE_MAPS_API_KEY} onError={() => setMapsLoadError(true)}>
              <MapSection
                value={current}
                disabled={disabled}
                panTarget={panTarget}
                initialAddressHint={initialAddressHint}
                onPick={handlePick}
                onPlaceSelected={handlePlaceSelected}
                onCenterRequest={requestCenter}
                geoApiRef={geoApiRef}
              />
            </APIProvider>
          )}

          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mt-3">
            <Button
              type="button"
              size="sm"
              variant="outline-primary"
              className="d-inline-flex align-items-center gap-2"
              onClick={handleUseCurrentLocation}
              disabled={disabled || locating}
            >
              {locating && <Spinner animation="border" size="sm" />}
              <span>{locating ? 'Locating...' : 'Use my current location'}</span>
            </Button>
            {mapsAvailable && (
              <Form.Check
                type="switch"
                id="geo_manual_entry"
                checked={manualEntry}
                disabled={disabled}
                onChange={(e) => setManualEntry(e.target.checked)}
                label={<span className="small">Manual entry</span>}
                className="mb-0"
              />
            )}
          </div>
          {locateError && <div className="small text-danger mt-1">{locateError}</div>}

          <Row className="g-2 mt-1">
            <Col xs={6}>
              <Form.Label className="fw-semibold mb-1">Latitude</Form.Label>
              <Form.Control
                type="number"
                step="any"
                min="-90"
                max="90"
                className="font-monospace"
                placeholder="e.g. 22.9751"
                value={current.latitude ?? ''}
                readOnly={!showManualInputs}
                disabled={disabled}
                onChange={(e) => handleManualCoordChange('latitude', e.target.value)}
                onBlur={handleManualCoordBlur}
              />
            </Col>
            <Col xs={6}>
              <Form.Label className="fw-semibold mb-1">Longitude</Form.Label>
              <Form.Control
                type="number"
                step="any"
                min="-180"
                max="180"
                className="font-monospace"
                placeholder="e.g. 88.4345"
                value={current.longitude ?? ''}
                readOnly={!showManualInputs}
                disabled={disabled}
                onChange={(e) => handleManualCoordChange('longitude', e.target.value)}
                onBlur={handleManualCoordBlur}
              />
            </Col>
            <Col xs={12}>
              <Form.Label className="fw-semibold mb-1 d-flex align-items-center justify-content-between">
                <span>Location Address</span>
                {hasPin && (
                  <a
                    href={`https://www.google.com/maps?q=${current.latitude},${current.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="small fw-normal"
                  >
                    Open in Google Maps
                  </a>
                )}
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="Auto-filled from the map pin"
                maxLength={500}
                value={current.geo_address || ''}
                disabled={disabled}
                onChange={(e) => update({ geo_address: e.target.value })}
              />
            </Col>
          </Row>
        </Col>

        <Col xs={12} lg={5}>
          <div className="mb-3">
            <Form.Label className="fw-semibold d-flex align-items-center justify-content-between">
              <span>
                Attendance Radius <span className="text-danger">*</span>
              </span>
              <span className="text-muted fw-normal">
                {RADIUS_MIN}–{RADIUS_MAX} m
              </span>
            </Form.Label>
            <div className="d-flex align-items-center gap-2">
              <Form.Range
                className="flex-grow-1"
                min={RADIUS_MIN}
                max={RADIUS_MAX}
                step={10}
                value={Math.min(Math.max(radiusNum, RADIUS_MIN), RADIUS_MAX)}
                disabled={disabled}
                onChange={(e) => update({ attendance_radius_m: Number(e.target.value) })}
              />
              <InputGroup style={{ width: '125px' }}>
                <Form.Control
                  type="number"
                  min={RADIUS_MIN}
                  max={RADIUS_MAX}
                  value={current.attendance_radius_m ?? ''}
                  disabled={disabled}
                  onChange={(e) =>
                    update({ attendance_radius_m: e.target.value === '' ? '' : Number(e.target.value) })
                  }
                />
                <InputGroup.Text>m</InputGroup.Text>
              </InputGroup>
            </div>
            <div className="small text-muted mt-1">
              Teachers must be within this distance of the pin to check in.
            </div>
          </div>

          <div className="mb-3">
            <Form.Label className="fw-semibold d-flex align-items-center justify-content-between">
              <span>
                GPS Max Accuracy <span className="text-danger">*</span>
              </span>
              <span className="text-muted fw-normal">
                {ACCURACY_MIN}–{ACCURACY_MAX} m
              </span>
            </Form.Label>
            <InputGroup>
              <Form.Control
                type="number"
                min={ACCURACY_MIN}
                max={ACCURACY_MAX}
                value={current.gps_max_accuracy_m ?? ''}
                disabled={disabled}
                onChange={(e) =>
                  update({ gps_max_accuracy_m: e.target.value === '' ? '' : Number(e.target.value) })
                }
              />
              <InputGroup.Text>m</InputGroup.Text>
            </InputGroup>
            <div className="small text-muted mt-1">
              Check-ins with a weaker GPS fix than this are rejected.
            </div>
          </div>
        </Col>
            </Row>
          </div>
        </div>
      </Collapse>
    </div>
  );
};

export default BranchLocationPicker;

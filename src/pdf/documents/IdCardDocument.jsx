import {
  Document,
  Page,
  View,
  Text,
  Image,
  Svg,
  Defs,
  LinearGradient,
  Stop,
  Rect,
  StyleSheet,
} from '@react-pdf/renderer';

// CR80 Standard Card: 54mm x 86mm (153.07pt x 243.78pt)
const CR80_SIZE = { width: '54mm', height: '86mm' };

const THEME_BY_TYPE = {
  student: { primary: '#0c2340', secondary: '#1d4ed8', accent: '#f59e0b', badge: 'STUDENT ID' },
  teacher: { primary: '#0f3d3e', secondary: '#0d9488', accent: '#eab308', badge: 'TEACHER ID' },
  staff: { primary: '#312e81', secondary: '#4f46e5', accent: '#38bdf8', badge: 'STAFF ID' },
};

const styles = StyleSheet.create({
  page: {
    fontFamily: 'NotoSans',
    backgroundColor: '#ffffff',
    position: 'relative',
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  headerBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: 54,
  },
  headerContent: {
    paddingTop: 6,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 46,
  },
  logoBox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImg: {
    width: 20,
    height: 20,
    objectFit: 'contain',
  },
  schoolTitleWrap: {
    flex: 1,
  },
  schoolTitle: {
    fontSize: 7.5,
    fontWeight: 700,
    color: '#ffffff',
    textTransform: 'uppercase',
    lineHeight: 1.15,
  },
  schoolSub: {
    fontSize: 5.5,
    color: '#e2e8f0',
    marginTop: 1,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingTop: 4,
  },
  rolePill: {
    paddingVertical: 1.5,
    paddingHorizontal: 7,
    borderRadius: 8,
    marginBottom: 4,
  },
  rolePillText: {
    fontSize: 5.5,
    fontWeight: 700,
    color: '#ffffff',
    letterSpacing: 0.5,
  },
  photoFrame: {
    width: 50,
    height: 56,
    borderRadius: 4,
    borderWidth: 1.5,
    overflow: 'hidden',
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  photoImg: {
    width: 50,
    height: 56,
    objectFit: 'cover',
  },
  photoPlaceholder: {
    fontSize: 5.5,
    color: '#94a3b8',
    textAlign: 'center',
    fontWeight: 700,
  },
  personName: {
    fontSize: 8.5,
    fontWeight: 700,
    color: '#0f172a',
    textAlign: 'center',
    textTransform: 'uppercase',
    marginBottom: 1,
  },
  personSub: {
    fontSize: 6.2,
    fontWeight: 600,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 5,
  },
  metaTable: {
    width: '100%',
    borderTopWidth: 0.6,
    borderTopColor: '#e2e8f0',
    paddingTop: 4,
  },
  metaRow: {
    flexDirection: 'row',
    marginBottom: 2.2,
  },
  metaLabel: {
    width: 44,
    fontSize: 5.6,
    fontWeight: 700,
    color: '#64748b',
  },
  metaVal: {
    flex: 1,
    fontSize: 5.8,
    fontWeight: 600,
    color: '#0f172a',
  },
  bottomRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 9,
    paddingBottom: 4,
  },
  qrImg: {
    width: 28,
    height: 28,
  },
  validityWrap: {
    flex: 1,
  },
  validityText: {
    fontSize: 5.2,
    color: '#475569',
  },
  footerStrip: {
    height: 11,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerText: {
    fontSize: 5,
    color: '#ffffff',
    fontWeight: 600,
    letterSpacing: 0.3,
  },
});

const formatSession = (raw) => {
  if (!raw) return '—';
  const str = String(raw).trim();
  if (/^\d{4}$/.test(str)) {
    const y = parseInt(str, 10);
    return `${y}-${y + 1}`;
  }
  return str || '—';
};

const formatDateShort = (raw) => {
  if (!raw) return '—';
  const str = String(raw).trim();
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return str;
};

const getValidity = (session) => {
  const match = String(session || '').match(/(\d{4})/g);
  if (match && match.length >= 2) return `31 Mar ${match[1]}`;
  if (match && match.length === 1) return `31 Mar ${match[0]}`;
  return '—';
};

const IdCardPage = ({ item, cardType }) => {
  const type = String(item.type || cardType || 'student').toLowerCase();
  const theme = THEME_BY_TYPE[type] || THEME_BY_TYPE.student;
  const school = item.school || {};
  const person = item.candidate || item.student || item.teacher || item.staff || {};

  const schoolTitle = school.school_title || school.school_name || 'SCHOOL';
  const schoolSubtitle = school.school_code ? `Code: ${school.school_code}` : '';
  const fullName = `${person.first_name || ''} ${person.last_name || ''}`.trim() || '—';
  const bloodGroup = item.blood_group_label || person.blood_group || '—';

  let subtitle;
  let fields;
  let footerLeft;

  if (type === 'student') {
    const session = formatSession(item.academic_year || person.academic_year);
    subtitle = `Class ${person.class_name || '-'}${person.section_name ? ` (${person.section_name})` : ''}`;
    fields = [
      ['Adm No.', person.admission_number || person.admission_no || '—'],
      ['Roll No.', person.roll_number || person.roll_no || '—'],
      ['Father', (person.father_name || '').trim() || '—'],
      ['Blood Grp', bloodGroup],
      ['Phone', person.primary_contact_number || person.emergency_contact || person.phone || '—'],
    ];
    footerLeft = `Session: ${session} | Valid: ${getValidity(session)}`;
  } else if (type === 'teacher') {
    subtitle = person.designation || person.subject || 'Faculty Member';
    fields = [
      ['Teacher ID', person.teacher_id || person.employee_id || person.id || '—'],
      ['Qualif.', person.qualification || '—'],
      ['Joined', formatDateShort(person.joining_date || person.date_of_joining)],
      ['Blood Grp', bloodGroup],
      ['Phone', person.phone || person.mobile || person.contact_no || '—'],
    ];
    footerLeft = 'Authorized Faculty Identity Card';
  } else {
    subtitle = person.role_name || person.designation || 'Staff Member';
    fields = [
      ['Emp ID', person.employee_id || person.staff_id || person.id || '—'],
      ['Dept.', person.department || person.role_name || '—'],
      ['Blood Grp', bloodGroup],
      ['Phone', person.phone || person.mobile || person.contact_no || '—'],
      ['Email', person.email || '—'],
    ];
    footerLeft = 'Authorized Staff Identity Card';
  }

  return (
    <Page size={CR80_SIZE} style={styles.page} wrap={false}>
      {/* Vector Gradient Header Banner */}
      <Svg style={styles.headerBg} viewBox="0 0 153 54">
        <Defs>
          <LinearGradient id={`grad-${type}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={theme.primary} />
            <Stop offset="1" stopColor={theme.secondary} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="153" height="50" fill={`url(#grad-${type})`} />
        <Rect x="0" y="50" width="153" height="3" fill={theme.accent} />
      </Svg>

      <View style={styles.headerContent}>
        {Boolean(item.school_logo_data_uri) && (
          <View style={styles.logoBox}>
            <Image src={item.school_logo_data_uri} style={styles.logoImg} />
          </View>
        )}
        <View style={styles.schoolTitleWrap}>
          <Text style={styles.schoolTitle} maxLines={2}>
            {schoolTitle}
          </Text>
          {Boolean(schoolSubtitle) && <Text style={styles.schoolSub}>{schoolSubtitle}</Text>}
        </View>
      </View>

      <View style={styles.body}>
        <View style={[styles.rolePill, { backgroundColor: theme.primary }]}>
          <Text style={styles.rolePillText}>{theme.badge}</Text>
        </View>

        <View style={[styles.photoFrame, { borderColor: theme.primary }]}>
          {item.photo_data_uri ? (
            <Image src={item.photo_data_uri} style={styles.photoImg} />
          ) : (
            <Text style={styles.photoPlaceholder}>PHOTO</Text>
          )}
        </View>

        <Text style={styles.personName} maxLines={2}>
          {fullName}
        </Text>
        <Text style={styles.personSub} maxLines={1}>
          {subtitle}
        </Text>

        <View style={styles.metaTable}>
          {fields.map(([label, val]) => (
            <View key={label} style={styles.metaRow}>
              <Text style={styles.metaLabel}>{label}:</Text>
              <Text style={styles.metaVal} maxLines={1}>
                {String(val)}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View>
        <View style={styles.bottomRow}>
          <View style={styles.validityWrap}>
            <Text style={styles.validityText}>{footerLeft}</Text>
          </View>
          {Boolean(item.qr_code_data_uri) && (
            <Image src={item.qr_code_data_uri} style={styles.qrImg} />
          )}
        </View>

        <View style={[styles.footerStrip, { backgroundColor: theme.primary }]}>
          <Text style={styles.footerText}>IF FOUND, PLEASE RETURN TO SCHOOL OFFICE</Text>
        </View>
      </View>
    </Page>
  );
};

const IdCardDocument = ({ type = 'student', items = [] }) => {
  const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
  return (
    <Document
      title={`ID Cards (${type.toUpperCase()} - ${list.length})`}
      creator="Growvidya School ERP"
    >
      {list.map((item, idx) => (
        <IdCardPage key={`idcard-${item.candidate?.id || item.id || idx}`} item={item} cardType={type} />
      ))}
    </Document>
  );
};

export default IdCardDocument;

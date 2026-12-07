import { Document, Page, View, Text, StyleSheet } from '@react-pdf/renderer';
import { formatReceiptDate } from '../pdfFormatters';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'NotoSans',
    fontSize: 8.5,
    color: '#0f172a',
    backgroundColor: '#ffffff',
    padding: 26,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    borderBottomWidth: 1.5,
    borderBottomColor: '#0c2340',
    paddingBottom: 8,
    marginBottom: 12,
  },
  schoolName: {
    fontSize: 15,
    fontWeight: 700,
    color: '#0c2340',
    textTransform: 'uppercase',
  },
  subtitle: {
    fontSize: 10,
    fontWeight: 600,
    color: '#1d4ed8',
    marginTop: 2,
  },
  metaRight: {
    alignItems: 'flex-end',
  },
  metaText: {
    fontSize: 8,
    color: '#64748b',
  },
  table: {
    width: '100%',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
  },
  trHead: {
    flexDirection: 'row',
    backgroundColor: '#0c2340',
  },
  th: {
    color: '#ffffff',
    fontSize: 8,
    fontWeight: 700,
    paddingVertical: 6,
    paddingHorizontal: 5,
    textAlign: 'center',
    borderRightWidth: 0.5,
    borderRightColor: '#334155',
  },
  tr: {
    flexDirection: 'row',
    borderTopWidth: 0.6,
    borderTopColor: '#cbd5e1',
  },
  trEven: {
    backgroundColor: '#f8fafc',
  },
  dayCell: {
    width: 78,
    backgroundColor: '#eff6ff',
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRightWidth: 0.75,
    borderRightColor: '#cbd5e1',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: 8.5,
    fontWeight: 700,
    color: '#0c2340',
  },
  slotCell: {
    flex: 1,
    paddingVertical: 5,
    paddingHorizontal: 5,
    borderRightWidth: 0.5,
    borderRightColor: '#cbd5e1',
  },
  slotSubject: {
    fontSize: 8,
    fontWeight: 700,
    color: '#0f172a',
  },
  slotSub: {
    fontSize: 7,
    color: '#475569',
    marginTop: 1,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 0.6,
    borderTopColor: '#e2e8f0',
    paddingTop: 6,
    marginTop: 10,
  },
  footerText: {
    fontSize: 7.5,
    color: '#64748b',
  },
});

const DAY_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const formatTimeShort = (t) => {
  if (!t) return '';
  if (/\b(AM|PM)\b/i.test(t)) return t;
  const parts = String(t).split(':');
  if (parts.length < 2) return t;
  let h = parseInt(parts[0], 10);
  const m = parts[1];
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
};

const TimetableDocument = ({
  title = 'Class Timetable',
  subtitle = '',
  schoolName = 'Growvidya School',
  routines = [],
  days = [],
}) => {
  const safeRoutines = Array.isArray(routines) ? routines : [];

  // Derive ordered day list
  const dayNames =
    Array.isArray(days) && days.length > 0
      ? days.map((d) => (typeof d === 'string' ? d : d.day_name || d.name || d.day)).filter(Boolean)
      : DAY_ORDER.filter((day) =>
          safeRoutines.some((r) => String(r.day_name || r.day || '').toLowerCase() === day.toLowerCase())
        );

  const effectiveDays = dayNames.length > 0 ? dayNames : DAY_ORDER.slice(0, 6);

  // Derive distinct time slots / periods
  const periodMap = new Map();
  safeRoutines.forEach((r) => {
    const label =
      r.period_name ||
      r.period_title ||
      (r.start_time ? `${formatTimeShort(r.start_time)} - ${formatTimeShort(r.end_time)}` : `Period ${r.period_id || ''}`);
    const key = String(r.period_id || label);
    if (!periodMap.has(key)) {
      periodMap.set(key, {
        key,
        label,
        time:
          r.start_time && r.end_time
            ? `${formatTimeShort(r.start_time)} - ${formatTimeShort(r.end_time)}`
            : '',
      });
    }
  });
  const periods = Array.from(periodMap.values());

  return (
    <Document title={title} creator="Growvidya School ERP">
      <Page size="A4" orientation="landscape" style={styles.page}>
        <View>
          <View style={styles.header}>
            <View>
              <Text style={styles.schoolName}>{schoolName}</Text>
              <Text style={styles.subtitle}>
                {title}
                {subtitle ? ` — ${subtitle}` : ''}
              </Text>
            </View>
            <View style={styles.metaRight}>
              <Text style={styles.metaText}>
                Generated: {formatReceiptDate(new Date().toISOString())}
              </Text>
            </View>
          </View>

          {periods.length === 0 ? (
            <View style={[styles.table, { padding: 20 }]}>
              <Text style={{ textAlign: 'center', color: '#64748b' }}>
                No timetable slots scheduled yet.
              </Text>
            </View>
          ) : (
            <View style={styles.table}>
              <View style={styles.trHead} fixed>
                <Text style={[styles.th, { width: 78, textAlign: 'left' }]}>Day</Text>
                {periods.map((p) => (
                  <View key={p.key} style={{ flex: 1, paddingVertical: 5, paddingHorizontal: 4, alignItems: 'center' }}>
                    <Text style={{ color: '#ffffff', fontSize: 7.5, fontWeight: 700, textAlign: 'center' }}>
                      {p.label}
                    </Text>
                    {Boolean(p.time) && p.time !== p.label && (
                      <Text style={{ color: '#cbd5e1', fontSize: 6.5, marginTop: 1 }}>{p.time}</Text>
                    )}
                  </View>
                ))}
              </View>

              {effectiveDays.map((dayName, dIdx) => (
                <View
                  key={dayName}
                  style={[styles.tr, dIdx % 2 === 1 && styles.trEven]}
                  wrap={false}
                >
                  <View style={styles.dayCell}>
                    <Text style={styles.dayText}>{dayName}</Text>
                  </View>
                  {periods.map((p) => {
                    const entry = safeRoutines.find((r) => {
                      const rDay = String(r.day_name || r.day || '').toLowerCase();
                      const rKey = String(
                        r.period_id ||
                          r.period_name ||
                          r.period_title ||
                          (r.start_time ? `${formatTimeShort(r.start_time)} - ${formatTimeShort(r.end_time)}` : '')
                      );
                      return rDay === dayName.toLowerCase() && rKey === p.key;
                    });
                    return (
                      <View key={`${dayName}-${p.key}`} style={styles.slotCell}>
                        {entry ? (
                          <>
                            <Text style={styles.slotSubject}>
                              {entry.subject_name || entry.subject || '-'}
                            </Text>
                            {Boolean(entry.teacher_name || entry.class_name) && (
                              <Text style={styles.slotSub}>
                                {entry.teacher_name ||
                                  `${entry.class_name || ''}${entry.section_name ? ` (${entry.section_name})` : ''}`}
                              </Text>
                            )}
                          </>
                        ) : (
                          <Text style={{ fontSize: 7.5, color: '#cbd5e1', textAlign: 'center' }}>
                            —
                          </Text>
                        )}
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>Official Weekly Routine • {schoolName}</Text>
          <Text
            style={styles.footerText}
            render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
          />
        </View>
      </Page>
    </Document>
  );
};

export default TimetableDocument;

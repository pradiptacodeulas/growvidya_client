import {
  Document,
  Page,
  View,
  Text,
  Image,
  ImageBackground,
  StyleSheet,
} from '@react-pdf/renderer';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'NotoSans',
    backgroundColor: '#ffffff',
  },
  borderBg: {
    width: '100%',
    height: '100%',
    padding: 58,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  fallbackOuter: {
    flex: 1,
    margin: 22,
    borderWidth: 4,
    borderColor: '#0c2340',
    padding: 6,
  },
  fallbackInner: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#b48a3e',
    padding: 34,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  topMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  metaText: {
    fontSize: 9,
    fontWeight: 600,
    color: '#475569',
  },
  headerCenter: {
    alignItems: 'center',
    marginBottom: 18,
  },
  logo: {
    width: 62,
    height: 62,
    objectFit: 'contain',
    marginBottom: 8,
  },
  schoolName: {
    fontSize: 20,
    fontWeight: 700,
    color: '#0c2340',
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  schoolSub: {
    fontSize: 9.5,
    color: '#475569',
    textAlign: 'center',
    marginTop: 3,
  },
  divider: {
    width: 140,
    height: 2,
    backgroundColor: '#b48a3e',
    alignSelf: 'center',
    marginVertical: 14,
  },
  heading: {
    fontSize: 22,
    fontWeight: 700,
    color: '#8a621c',
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginBottom: 22,
  },
  bodyWrap: {
    paddingHorizontal: 14,
  },
  paragraph: {
    fontSize: 12,
    lineHeight: 1.85,
    color: '#1e293b',
    textAlign: 'justify',
    marginBottom: 12,
  },
  highlight: {
    fontWeight: 700,
    color: '#0c2340',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 40,
    paddingHorizontal: 14,
  },
  sealBox: {
    width: 120,
    alignItems: 'center',
  },
  sigBox: {
    width: 170,
    alignItems: 'center',
  },
  sigLine: {
    width: '100%',
    height: 28,
    borderBottomWidth: 1,
    borderBottomColor: '#0c2340',
    marginBottom: 5,
  },
  sigTitle: {
    fontSize: 10.5,
    fontWeight: 700,
    color: '#0c2340',
  },
  sigSub: {
    fontSize: 8.5,
    color: '#64748b',
  },
});

/**
 * Parses certificate description into paragraphs of plain + highlighted text runs.
 * Exact client-side port of certificatePdf.service.js formatCertificateBodyHtml.
 */
const parseCertificateParagraphs = (rawDescription, cert) => {
  const fullName = `${cert.first_name || ''} ${cert.last_name || ''}`.trim() || 'Student';
  const guardian = cert.guardian_name || '—';
  const admNo = cert.admission_number || `AD${cert.student_id || cert.id || ''}`;
  const rollNo = cert.roll_number || '—';
  const clsName = cert.class_name || '—';
  const secName = cert.section_name || '—';
  const academicYear = cert.academic_year_name || cert.academic_year || '';

  if (!rawDescription || !String(rawDescription).trim()) {
    return [
      [
        { text: 'This is to certify that ', hl: false },
        { text: fullName, hl: true },
        { text: ', bearing Admission No. ', hl: false },
        { text: admNo, hl: true },
        { text: ' and Roll No. ', hl: false },
        { text: rollNo, hl: true },
        { text: ' of Class ', hl: false },
        { text: `${clsName} (Section ${secName})`, hl: true },
        {
          text: ', has successfully satisfied all requirements and bears an exemplary moral character and conduct.',
          hl: false,
        },
      ],
    ];
  }

  let text = String(rawDescription)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/<[^>]+>/g, '');

  text = text.replace(
    /(\d{4})-(\d{2})-(\d{2})(?:\s+\d{2}:\d{2}:\d{2})?/g,
    (_, y, mo, d) => `${d}/${mo}/${y}`
  );

  text = text
    .replace(/\{\{\s*(?:student_)?name\s*\}\}/gi, `~~~HL~~~${fullName}~~~END_HL~~~`)
    .replace(/\{\{\s*(?:guardian|father)_name\s*\}\}/gi, `~~~HL~~~${guardian}~~~END_HL~~~`)
    .replace(/\{\{\s*class(?:_name)?\s*\}\}/gi, `~~~HL~~~${clsName}~~~END_HL~~~`)
    .replace(/\{\{\s*section\s*\}\}/gi, `~~~HL~~~${secName}~~~END_HL~~~`)
    .replace(/\{\{\s*roll_(?:number|no)\s*\}\}/gi, `~~~HL~~~${rollNo}~~~END_HL~~~`)
    .replace(/\{\{\s*academic_year\s*\}\}/gi, `~~~HL~~~${academicYear}~~~END_HL~~~`)
    .replace(/\{\{\s*(?:admission_number|admission_no)\s*\}\}/gi, `~~~HL~~~${admNo}~~~END_HL~~~`)
    .replace(/Mr\.\/Ms\.\s*_{2,}/gi, `Mr./Ms. ~~~HL~~~${fullName}~~~END_HL~~~`)
    .replace(
      /son\/daughter of Mr\.\/Mrs\.\s*_{2,}/gi,
      `son/daughter of Mr./Mrs. ~~~HL~~~${guardian}~~~END_HL~~~`
    );

  return text
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .map((para) => {
      const tokens = [];
      const regex = /~~~HL~~~([\s\S]*?)~~~END_HL~~~/g;
      let lastIdx = 0;
      let match;
      while ((match = regex.exec(para)) !== null) {
        if (match.index > lastIdx) {
          tokens.push({ text: para.slice(lastIdx, match.index), hl: false });
        }
        tokens.push({ text: match[1], hl: true });
        lastIdx = regex.lastIndex;
      }
      if (lastIdx < para.length) {
        tokens.push({ text: para.slice(lastIdx), hl: false });
      }
      return tokens;
    });
};

const formatCertDate = (raw) => {
  const str = String(raw || new Date().toISOString().split('T')[0]);
  const [y, m, d] = str.split('T')[0].split('-');
  return d && m && y ? `${d}/${m}/${y}` : str;
};

const CertificateInner = ({ cert }) => {
  const serialNo = cert.id ? `CERT-${String(cert.id).padStart(5, '0')}` : '-';
  const issueDate = formatCertDate(cert.certificate_date || cert.date);
  const heading = cert.certificate_heading || cert.template_name || 'CERTIFICATE';
  const paragraphs = parseCertificateParagraphs(cert.certificate_description || cert.description, cert);

  return (
    <>
      <View>
        <View style={styles.topMetaRow}>
          <Text style={styles.metaText}>Ref / Serial No: {serialNo}</Text>
          <Text style={styles.metaText}>Date: {issueDate}</Text>
        </View>

        <View style={styles.headerCenter}>
          {Boolean(cert.school_logo_data_uri) && (
            <Image src={cert.school_logo_data_uri} style={styles.logo} />
          )}
          <Text style={styles.schoolName}>{cert.school_name || 'SCHOOL'}</Text>
          {Boolean(cert.affiliation_board || cert.affiliation) && (
            <Text style={styles.schoolSub}>{cert.affiliation_board || cert.affiliation}</Text>
          )}
          {Boolean(cert.school_address) && (
            <Text style={styles.schoolSub}>{cert.school_address}</Text>
          )}
          {Boolean(cert.school_code) && (
            <Text style={styles.schoolSub}>School Code: {cert.school_code}</Text>
          )}
        </View>

        <View style={styles.divider} />
        <Text style={styles.heading}>{heading}</Text>

        <View style={styles.bodyWrap}>
          {paragraphs.map((runs, pIdx) => (
            <Text key={`p-${pIdx}`} style={styles.paragraph}>
              {runs.map((run, rIdx) => (
                <Text key={`r-${rIdx}`} style={run.hl ? styles.highlight : undefined}>
                  {run.text}
                </Text>
              ))}
            </Text>
          ))}
        </View>
      </View>

      <View style={styles.footerRow}>
        <View style={styles.sealBox}>
          <Text style={styles.sigSub}>School Seal</Text>
        </View>
        <View style={styles.sigBox}>
          <View style={styles.sigLine} />
          <Text style={styles.sigTitle}>{cert.certified_by || 'Principal'}</Text>
          <Text style={styles.sigSub}>Authorized Signatory</Text>
        </View>
      </View>
    </>
  );
};

const CertificatePage = ({ cert }) => (
  <Page size="A4" style={styles.page} wrap={false}>
    {cert.border_image_data_uri ? (
      <ImageBackground src={cert.border_image_data_uri} style={styles.borderBg}>
        <CertificateInner cert={cert} />
      </ImageBackground>
    ) : (
      <View style={styles.fallbackOuter}>
        <View style={styles.fallbackInner}>
          <CertificateInner cert={cert} />
        </View>
      </View>
    )}
  </Page>
);

const CertificateDocument = ({ certificates = [] }) => {
  const list = (Array.isArray(certificates) ? certificates : [certificates]).filter(Boolean);
  return (
    <Document title={`Student Certificates (${list.length})`} creator="Growvidya School ERP">
      {list.map((cert, idx) => (
        <CertificatePage key={`cert-${cert.id || idx}`} cert={cert} />
      ))}
    </Document>
  );
};

export default CertificateDocument;

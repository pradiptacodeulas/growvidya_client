import { Document, Page, View, Text, Image, StyleSheet } from '@react-pdf/renderer';

const CARD_SIZE = { width: '5in', height: '3in' };

const styles = StyleSheet.create({
  page: {
    fontFamily: 'NotoSans',
    backgroundColor: '#ffffff',
    padding: 12,
  },
  frame: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#0c2340',
    borderRadius: 4,
    padding: 10,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#0c2340',
    paddingBottom: 6,
    marginBottom: 8,
  },
  logo: {
    width: 32,
    height: 32,
    objectFit: 'contain',
    marginRight: 8,
  },
  headerText: {
    flex: 1,
  },
  schoolName: {
    fontSize: 11,
    fontWeight: 700,
    color: '#0c2340',
    textTransform: 'uppercase',
  },
  cardSub: {
    fontSize: 7.5,
    fontWeight: 700,
    color: '#1d4ed8',
    letterSpacing: 0.6,
    marginTop: 1,
  },
  cardNoBadge: {
    backgroundColor: '#f1f5f9',
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderRadius: 3,
    paddingVertical: 3,
    paddingHorizontal: 6,
    alignItems: 'flex-end',
  },
  cardNoLabel: {
    fontSize: 6,
    color: '#64748b',
    fontWeight: 700,
    textTransform: 'uppercase',
  },
  cardNoVal: {
    fontSize: 8.5,
    fontWeight: 700,
    color: '#0c2340',
  },
  body: {
    flexDirection: 'row',
    gap: 10,
    flex: 1,
  },
  detailsCol: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  label: {
    width: 78,
    fontSize: 7.8,
    fontWeight: 700,
    color: '#475569',
  },
  val: {
    flex: 1,
    fontSize: 8.2,
    fontWeight: 600,
    color: '#0f172a',
  },
  photoBox: {
    width: 66,
    height: 78,
    borderWidth: 1,
    borderColor: '#94a3b8',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoImg: {
    width: 66,
    height: 78,
    objectFit: 'cover',
  },
  photoPlaceholder: {
    fontSize: 6.5,
    color: '#94a3b8',
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingTop: 6,
  },
  sigCol: {
    width: 115,
    alignItems: 'center',
  },
  sigLine: {
    width: '100%',
    height: 16,
    borderBottomWidth: 0.75,
    borderBottomColor: '#64748b',
    marginBottom: 2,
  },
  sigLabel: {
    fontSize: 6.8,
    fontWeight: 700,
    color: '#475569',
  },
});

const LibraryIdCardDocument = ({ member = {} }) => {
  const memberType = String(member.member_type || 'STUDENT').trim().toUpperCase();
  const isStudent = memberType === 'STUDENT';
  const primaryPhoneLabel = isStudent
    ? "Student's Phone"
    : memberType === 'TEACHER'
    ? "Teacher's Phone"
    : "Member's Phone";
  const signatureLabel = isStudent
    ? 'Signature of Student'
    : memberType === 'TEACHER'
    ? 'Signature of Teacher'
    : 'Signature of Member';

  return (
    <Document
      title={`Library ID Card - ${member.library_card_no || member.id || ''}`}
      creator="Growvidya School ERP"
    >
      <Page size={CARD_SIZE} style={styles.page} wrap={false}>
        <View style={styles.frame}>
          <View style={styles.header}>
            {Boolean(member.school_logo_data_uri) && (
              <Image src={member.school_logo_data_uri} style={styles.logo} />
            )}
            <View style={styles.headerText}>
              <Text style={styles.schoolName} maxLines={1}>
                {member.school_name || 'SCHOOL LIBRARY'}
              </Text>
              <Text style={styles.cardSub}>LIBRARY MEMBERSHIP CARD</Text>
            </View>
            <View style={styles.cardNoBadge}>
              <Text style={styles.cardNoLabel}>Card No.</Text>
              <Text style={styles.cardNoVal}>{member.library_card_no || '-'}</Text>
            </View>
          </View>

          <View style={styles.body}>
            <View style={styles.detailsCol}>
              <View style={styles.row}>
                <Text style={styles.label}>Member Name:</Text>
                <Text style={styles.val}>
                  {String(member.member_name || '-').toUpperCase()}
                </Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.label}>Category:</Text>
                <Text style={styles.val}>{memberType}</Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.label}>{primaryPhoneLabel}:</Text>
                <Text style={styles.val}>{member.member_phone || '-'}</Text>
              </View>
              {(isStudent || member.guardian_phone) && (
                <View style={styles.row}>
                  <Text style={styles.label}>
                    {isStudent ? "Guardian's Phone:" : 'Emergency Phone:'}
                  </Text>
                  <Text style={styles.val}>{member.guardian_phone || '-'}</Text>
                </View>
              )}
              <View style={styles.row}>
                <Text style={styles.label}>Address:</Text>
                <Text style={styles.val} maxLines={2}>
                  {member.member_address || '-'}
                </Text>
              </View>
            </View>

            <View style={styles.photoBox}>
              {member.member_photo_data_uri ? (
                <Image src={member.member_photo_data_uri} style={styles.photoImg} />
              ) : (
                <Text style={styles.photoPlaceholder}>MEMBER{'\n'}PHOTO</Text>
              )}
            </View>
          </View>

          <View style={styles.footer}>
            <View style={styles.sigCol}>
              <View style={styles.sigLine} />
              <Text style={styles.sigLabel}>{signatureLabel}</Text>
            </View>
            <View style={styles.sigCol}>
              <View style={styles.sigLine} />
              <Text style={styles.sigLabel}>Librarian / Principal</Text>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  );
};

export default LibraryIdCardDocument;

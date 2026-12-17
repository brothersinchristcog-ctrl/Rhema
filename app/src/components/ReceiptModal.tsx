import React, { useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  Platform,
  Alert,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Download } from 'lucide-react-native';
import ViewShot from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { useTheme, FONT_STYLE_OPTIONS } from '../context/ThemeContext';
import { useChurch } from '../context/ChurchContext';
import { RHEMA_CHURCH_NAME } from '../constants/ChurchConfig';

export interface DonationRecord {
  id: string;
  amount: number;
  category: string;
  date: string;
  userName: string;
  paymentId?: string;
  orderId?: string;
  paymentMethod?: string;
  status?: string;
}

interface ReceiptModalProps {
  visible: boolean;
  onClose: () => void;
  donation: DonationRecord | null;
}

export default function ReceiptModal({ visible, onClose, donation }: ReceiptModalProps) {
  const viewShotRef = useRef<ViewShot>(null);
  const insets = useSafeAreaInsets();
  const { isDark, colors, fontStyle, scaleFont } = useTheme();
  const { activeChurch } = useChurch();

  if (!donation) return null;

  const churchName = activeChurch?.name || RHEMA_CHURCH_NAME;
  const churchEmail = activeChurch?.contactEmail || 'rhemaglobalministries@gmail.com';

  const activeFontOption = FONT_STYLE_OPTIONS.find(o => o.id === fontStyle) || FONT_STYLE_OPTIONS[0];
  const appFontFamily = activeFontOption.family;
  const fStyle = { fontFamily: appFontFamily };

  const screenBg = isDark ? '#000000' : (colors.surface || '#FFFFFF');
  const primaryText = isDark ? '#FFFFFF' : (colors.text || '#0F172A');
  const headerBorder = isDark ? '#27272A' : '#CBD5E1';
  const btnBg = isDark ? '#FFFFFF' : '#000000';
  const btnText = isDark ? '#000000' : '#FFFFFF';

  const dateObj = new Date(donation.date);
  const dateStr = dateObj.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const yyyymmdd = `${yyyy}${mm}${dd}`;

  const cleanCatCode = (donation.category || 'GIV').replace(/[^a-zA-Z]/g, '').substring(0, 3).toUpperCase() || 'GIV';
  const shortRef = donation.id ? `-${donation.id.slice(-4).toUpperCase()}` : '';
  const receiptNo = `RGM-${cleanCatCode}-${yyyymmdd}${shortRef}`;
  const isPaid = ['completed', 'success', 'paid', 'approved', 'confirmed'].includes((donation.status || '').toLowerCase());

  const handleDownload = async () => {
    try {
      if (viewShotRef.current && viewShotRef.current.capture) {
        const uri = await viewShotRef.current.capture();
        
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, {
            mimeType: 'image/jpeg',
            dialogTitle: 'Share Receipt',
          });
        } else {
          Alert.alert('Error', 'Sharing is not available on this device');
        }
      }
    } catch (error) {
      console.error('Failed to capture receipt:', error);
      Alert.alert('Error', 'Failed to save receipt image.');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: screenBg }]}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={screenBg} />

        {/* Top Header with Back Button & Bottom Line */}
        <View
          style={[
            styles.topHeader,
            {
              backgroundColor: screenBg,
              borderBottomColor: headerBorder,
              paddingTop: Math.max(insets.top, Platform.OS === 'ios' ? 16 : 12) + 4,
            },
          ]}
        >
          <TouchableOpacity
            onPress={onClose}
            style={styles.backBtn}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <ArrowLeft size={22} color={primaryText} strokeWidth={2.2} />
          </TouchableOpacity>
          <Text style={[styles.topHeaderTitle, fStyle, { color: primaryText, fontSize: scaleFont(19) }]} numberOfLines={1}>
            Official Receipt
          </Text>
          <View style={{ width: 40, height: 40 }} />
        </View>

        <ScrollView
          style={styles.contentScroll}
          contentContainerStyle={styles.contentScrollInner}
          showsVerticalScrollIndicator={false}
        >
          <ViewShot ref={viewShotRef} options={{ format: 'jpg', quality: 0.95 }} style={styles.receiptContainerWrapper}>
            <View style={styles.receiptCard}>
              <View style={styles.watermarkContainer} pointerEvents="none">
                <Text style={styles.watermarkText}>Rhema Global Ministries</Text>
              </View>
              <View>
                {/* Header */}
                <View style={styles.receiptHeader}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={[styles.churchName, fStyle]} numberOfLines={1} adjustsFontSizeToFit>{churchName}</Text>
                    <Text style={[styles.churchEmail, fStyle]} numberOfLines={1} adjustsFontSizeToFit>{churchEmail}</Text>
                  </View>
                  <View style={styles.receiptBadgeWrapper}>
                     <View style={[styles.receiptBadge, isPaid && { backgroundColor: '#065f46' }]}>
                       <Text style={[styles.receiptBadgeText, fStyle]}>{isPaid ? 'VERIFIED RECEIPT' : 'RECEIPT'}</Text>
                     </View>
                     <Text style={[styles.receiptMetaText, fStyle]}>Receipt No: <Text style={[styles.boldText, fStyle]}>{receiptNo}</Text></Text>
                     <Text style={[styles.receiptMetaText, fStyle]}>Date: <Text style={[styles.boldText, fStyle]}>{dateStr}</Text></Text>
                  </View>
                </View>

                {/* Acknowledgment */}
                <View style={styles.ackBox}>
                  <Text style={[styles.ackText, fStyle]} numberOfLines={2} adjustsFontSizeToFit>
                    We gratefully acknowledge the receipt of <Text style={[styles.ackAmount, fStyle]}>₹{Number(donation.amount || 0).toLocaleString('en-IN')}</Text> from <Text style={[styles.ackName, fStyle]}>{donation.userName || 'Anonymous'}</Text>{'\n'}as a generous contribution towards <Text style={[styles.ackCategory, fStyle]}>{donation.category}</Text>.
                  </Text>
                </View>

                {/* Table */}
                <View style={styles.table}>
                  <View style={styles.tableHeader}>
                    <Text style={[styles.tableHeaderText, fStyle, { flex: 2 }]} numberOfLines={1}>DONATION TYPE</Text>
                    <Text style={[styles.tableHeaderText, fStyle, { flex: 2 }]} numberOfLines={1}>PAYMENT METHOD</Text>
                    <Text style={[styles.tableHeaderText, fStyle, { flex: 1.5, textAlign: 'right' }]} numberOfLines={1}>AMOUNT</Text>
                  </View>
                  <View style={styles.tableRow}>
                    <Text style={[styles.tableCellText, fStyle, { flex: 2, fontWeight: '700' }]} numberOfLines={1}>{donation.category}</Text>
                    <Text style={[styles.tableCellText, fStyle, { flex: 2, color: '#64748b' }]} numberOfLines={1}>{donation.paymentMethod || 'Razorpay · Online'}</Text>
                    <Text style={[styles.tableCellText, fStyle, { flex: 1.5, textAlign: 'right', fontWeight: '700' }]} numberOfLines={1}>₹{Number(donation.amount || 0).toLocaleString('en-IN')}</Text>
                  </View>
                  {!!donation.paymentId && (
                    <View style={[styles.tableRow, { borderBottomWidth: 0, paddingTop: 10, paddingBottom: 4 }]}>
                      <Text style={[styles.receiptMetaText, fStyle, { color: '#475569' }]} numberOfLines={1}>
                        Transaction ID: <Text style={[styles.boldText, fStyle]}>{donation.paymentId}</Text>
                      </Text>
                    </View>
                  )}
                </View>
              </View>

              <View>
                {/* Signature */}
                <View style={styles.signatureSection}>
                   <Text style={styles.signatureName} numberOfLines={1}>{donation.userName || 'Member'}</Text>
                   <View style={styles.signatureLine} />
                   <Text style={[styles.signatureRole, fStyle]}>Signature</Text>
                </View>

                {/* Thank you note */}
                <View style={styles.thankYouBox}>
                   <Text style={[styles.thankYouText, fStyle]}>
                     {donation.category === 'Building' 
                       ? `Thank you for your generous donation to ${churchName}.` 
                       : `Thank you for your faithful giving to ${churchName}.`}
                   </Text>
                   <Text style={[styles.thankYouText, fStyle]}>Your support helps us continue our mission and serve the community. ♥</Text>
                </View>
              </View>

            </View>
          </ViewShot>
        </ScrollView>

        {/* Fixed Action Footer */}
        <View
          style={[
            styles.actionFooter,
            {
              backgroundColor: screenBg,
              borderTopColor: headerBorder,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
            },
          ]}
        >
           <TouchableOpacity
             style={[
               styles.closeBtnFooter,
               {
                 backgroundColor: isDark ? '#18181B' : '#F8FAFC',
                 borderColor: headerBorder,
                 borderWidth: 1.2,
               },
             ]}
             onPress={onClose}
             activeOpacity={0.8}
           >
              <Text style={[styles.closeBtnFooterText, fStyle, { color: primaryText, fontSize: scaleFont(15) }]}>Close</Text>
           </TouchableOpacity>
           
           <TouchableOpacity style={[styles.downloadBtn, { backgroundColor: btnBg }]} onPress={handleDownload} activeOpacity={0.85}>
              <Download size={18} color={btnText} />
              <Text style={[styles.downloadBtnText, fStyle, { color: btnText, fontSize: scaleFont(15) }]}>Download</Text>
           </TouchableOpacity>
        </View>

      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#f5efe6',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 12,
    borderBottomWidth: 1.2,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topHeaderTitle: {
    flex: 1,
    textAlign: 'center',
    color: '#1a1a1a',
    fontSize: 19,
    fontWeight: '800',
  },
  contentScroll: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  contentScrollInner: {
    flexGrow: 1,
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  receiptContainerWrapper: {
    backgroundColor: '#ffffff',
    width: '100%',
    flexGrow: 1,
    borderRadius: 0,
    overflow: 'hidden',
  },
  receiptCard: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 24,
    backgroundColor: '#ffffff',
    position: 'relative',
    overflow: 'hidden',
  },
  watermarkContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 0,
  },
  watermarkText: {
    fontSize: 26,
    fontWeight: '800',
    color: 'rgba(15, 23, 42, 0.06)',
    letterSpacing: 2,
    textAlign: 'center',
    transform: [{ rotate: '-30deg' }],
    width: '130%',
  },
  receiptHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#CBD5E1',
    paddingBottom: 16,
  },
  churchName: {
    fontSize: 18,
    fontWeight: '800',
    fontFamily: 'serif',
    color: '#1a1a1a',
  },
  churchEmail: {
    fontSize: 9,
    color: '#334155', // Changed from #94a3b8 for better visibility
    marginTop: 4,
  },
  receiptBadgeWrapper: {
    alignItems: 'flex-end',
  },
  receiptBadge: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 4,
    marginBottom: 8,
  },
  receiptBadgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
  },
  receiptMetaText: {
    fontSize: 9,
    color: '#334155', // Changed from #64748b for better visibility
    marginTop: 2,
  },
  boldText: {
    fontWeight: '700',
    color: '#1e293b',
  },
  ackBox: {
    backgroundColor: '#f8fafc',
    padding: 16,
    borderRadius: 8,
    marginBottom: 24,
    alignItems: 'center',
  },
  ackText: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
  },
  ackAmount: {
    color: '#d4af37',
    fontWeight: '700',
    fontStyle: 'italic',
    fontSize: 12,
  },
  ackName: {
    fontWeight: '700',
    color: '#1e293b',
  },
  ackCategory: {
    fontWeight: '700',
    color: '#1e293b',
  },
  table: {
    marginBottom: 32,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  tableHeaderText: {
    fontSize: 8,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  tableCellText: {
    fontSize: 11,
    color: '#334155',
  },
  signatureSection: {
    alignItems: 'flex-end',
    marginBottom: 32,
  },
  signatureName: {
    fontFamily: 'DancingScript_700Bold', 
    fontSize: 14, 
    color: '#1a1a1a',
    marginBottom: 4,
    fontStyle: 'italic',
  },
  signatureLine: {
    height: 1,
    backgroundColor: '#cbd5e1',
    width: 140,
    marginBottom: 4,
  },
  signatureRole: {
    fontSize: 9,
    color: '#334155', // Changed from #64748b for better visibility
  },
  thankYouBox: {
    backgroundColor: '#fef3c7',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  thankYouText: {
    fontSize: 9,
    color: '#1e293b',
    textAlign: 'center',
    fontWeight: '600',
    lineHeight: 14,
  },
  actionFooter: {
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  closeBtnFooter: {
    flex: 1,
    paddingVertical: 13,
    paddingHorizontal: 20,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnFooterText: {
    fontSize: 15,
    fontWeight: '700',
  },
  downloadBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    paddingHorizontal: 20,
    borderRadius: 14,
    gap: 8,
  },
  downloadBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  }
});

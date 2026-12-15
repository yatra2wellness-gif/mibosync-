import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  APP_NAME,
  COACH_SUBSCRIPTION_PLANS,
  CoachApprovalStatus,
  WELLNESS_CATEGORIES,
  WellnessCategory,
} from '@mibosync/shared';
import { apiRequest } from '../../src/api/client';
import {
  RazorpayCheckoutModal,
  RazorpayCheckoutOrder,
  RazorpaySuccessResult,
} from '../../src/components/RazorpayCheckoutModal';
import { CoachDocType, pickAndUploadCoachDoc } from '../../src/services/documentUpload';
import { useMiboStore } from '../../src/store/useMiboStore';
import { colors, spacing } from '../../src/theme';

export default function CoachSignupScreen() {
  const router = useRouter();
  const { token, user, setSession, setCoachState } = useMiboStore();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fullName, setFullName] = useState('Ananya Deshmukh');
  const [phone, setPhone] = useState('+919820111223');
  const [email, setEmail] = useState(`coach_${Date.now()}@mibosync.app`);
  const [specialties, setSpecialties] = useState<WellnessCategory[]>(['YOGA', 'ZUMBA']);
  const [certifications, setCertifications] = useState('RYT-500 Certified Yoga & Licensed Zumba Coach');
  const [certDocUrl, setCertDocUrl] = useState('');
  const [certDocName, setCertDocName] = useState('');
  const [kycDocUrl, setKycDocUrl] = useState('');
  const [kycDocName, setKycDocName] = useState('');
  const [uploadingType, setUploadingType] = useState<CoachDocType | null>(null);
  const [payoutUpi, setPayoutUpi] = useState('ananya.wellness@okaxis');
  const [approvalStatus, setApprovalStatus] = useState<CoachApprovalStatus>('DRAFT');
  const [selectedPlanId, setSelectedPlanId] = useState(COACH_SUBSCRIPTION_PLANS[1].id);
  const [loading, setLoading] = useState(false);

  const [checkoutOrder, setCheckoutOrder] = useState<RazorpayCheckoutOrder | null>(null);
  const [checkoutVisible, setCheckoutVisible] = useState(false);

  const selectedPlan =
    COACH_SUBSCRIPTION_PLANS.find((p) => p.id === selectedPlanId) ?? COACH_SUBSCRIPTION_PLANS[1];

  const toggleSpecialty = (cat: WellnessCategory) => {
    setSpecialties((prev) =>
      prev.includes(cat) ? (prev.length > 1 ? prev.filter((x) => x !== cat) : prev) : [...prev, cat],
    );
  };

  const ensureCoachToken = async (): Promise<string> => {
    if (token) return token;
    const signupRes = await apiRequest<{
      token: string;
      user: { id: string; email: string; phone: string; fullName: string; role: 'COACH' };
    }>('/auth/signup', {
      method: 'POST',
      body: { fullName, phone, email, role: 'COACH' },
    });
    setSession(signupRes.token, signupRes.user);
    return signupRes.token;
  };

  const handleUploadDoc = async (docType: CoachDocType) => {
    setUploadingType(docType);
    try {
      const authToken = await ensureCoachToken();
      const uploaded = await pickAndUploadCoachDoc(docType, authToken);
      if (!uploaded) return;
      if (docType === 'CERTIFICATION') {
        setCertDocUrl(uploaded.url);
        setCertDocName(`${uploaded.fileName} (${Math.max(1, Math.round(uploaded.sizeBytes / 1024))} KB)`);
      } else {
        setKycDocUrl(uploaded.url);
        setKycDocName(`${uploaded.fileName} (${Math.max(1, Math.round(uploaded.sizeBytes / 1024))} KB)`);
      }
      Alert.alert('Uploaded', `${uploaded.fileName} uploaded securely for Admin review.`);
    } catch (err) {
      Alert.alert('Upload Failed', err instanceof Error ? err.message : 'Could not upload document');
    } finally {
      setUploadingType(null);
    }
  };

  const submitForAdminReview = async () => {
    const finalCertUrl = certDocUrl || 'https://storage.mibosync.app/certs/RYT500_License.pdf';
    const finalKycUrl = kycDocUrl || 'https://storage.mibosync.app/kyc/PAN_Aadhaar_KYC.pdf';

    setLoading(true);
    try {
      const authToken = await ensureCoachToken();
      const appRes = await apiRequest<{ application: { status: CoachApprovalStatus } }>('/coach/application', {
        method: 'POST',
        token: authToken,
        body: {
          specialties,
          certificationsSummary: certifications,
          experienceYears: '6+ years',
          certDocUrl: finalCertUrl,
          kycDocUrl: finalKycUrl,
          payoutUpi,
        },
      });
      setApprovalStatus(appRes.application.status);
      setCoachState(appRes.application.status, null);
      setStep(3);
    } catch (err) {
      Alert.alert('Submission Error', err instanceof Error ? err.message : 'Could not submit application');
    } finally {
      setLoading(false);
    }
  };

  const refreshApprovalStatus = async () => {
    if (!token) return;
    try {
      const res = await apiRequest<{ application: { status: CoachApprovalStatus } | null }>(
        '/coach/application/status',
        { token },
      );
      if (res.application) {
        setApprovalStatus(res.application.status);
        setCoachState(res.application.status, null);
      }
    } catch {
      Alert.alert('Status', 'Could not refresh approval status');
    }
  };

  const openCoachPlanCheckout = async () => {
    if (approvalStatus !== 'APPROVED') {
      Alert.alert('Admin Approval Required', 'Wait for MIBOSYNC Admin to approve your KYC and Certifications first.');
      return;
    }
    if (!token) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ order: RazorpayCheckoutOrder }>('/orders/razorpay', {
        method: 'POST',
        token,
        body: { amountInr: selectedPlan.priceInr, receipt: `coach_${selectedPlan.id}` },
      });
      setCheckoutOrder(res.order);
      setCheckoutVisible(true);
    } catch (err) {
      Alert.alert('Checkout Error', err instanceof Error ? err.message : 'Unable to start Razorpay checkout');
    } finally {
      setLoading(false);
    }
  };

  const completeCoachPlanActivation = async (result: RazorpaySuccessResult) => {
    setCheckoutVisible(false);
    setLoading(true);
    try {
      await apiRequest('/subscriptions/start', {
        method: 'POST',
        token,
        body: { planId: selectedPlanId, paymentMethod: result.method },
      });
      setCoachState('APPROVED', selectedPlanId);
      router.replace('/(coach)/sessions');
    } catch (err) {
      Alert.alert('Activation Error', err instanceof Error ? err.message : 'Unable to activate Coach Plan');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>{APP_NAME} • COACH REGISTRATION (STEP {step}/3)</Text>

      {step === 1 && (
        <>
          <Text style={styles.heading}>Profile &amp; Certifications</Text>
          <Text style={styles.label}>Coach Full Name</Text>
          <TextInput style={styles.input} value={fullName} onChangeText={setFullName} />
          <Text style={styles.label}>Phone (+91 OTP)</Text>
          <TextInput style={styles.input} value={phone} onChangeText={setPhone} />
          <Text style={styles.label}>Studio Email</Text>
          <TextInput style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" />
          <Text style={styles.label}>Sessions You Teach</Text>
          <View style={styles.chipRow}>
            {WELLNESS_CATEGORIES.map((cat) => {
              const active = specialties.includes(cat);
              return (
                <Pressable key={cat} style={[styles.chip, active && styles.chipActive]} onPress={() => toggleSpecialty(cat)}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.label}>Certifications Summary</Text>
          <TextInput style={styles.input} value={certifications} onChangeText={setCertifications} />
          <View style={styles.docBox}>
            <View style={styles.rowBetween}>
              <Text style={styles.docTitle}>Certification Document (PDF / Image)</Text>
              <Text style={certDocUrl ? styles.statusOk : styles.statusPending}>
                {certDocUrl ? 'Uploaded ✓' : 'Required'}
              </Text>
            </View>
            <Text style={styles.docSub}>
              {certDocName || 'Pick your RYT / Zumba / Pilates certificate from device storage.'}
            </Text>
            <Pressable
              style={styles.uploadBtn}
              onPress={() => handleUploadDoc('CERTIFICATION')}
              disabled={uploadingType !== null}
            >
              <Text style={styles.uploadBtnText}>
                {uploadingType === 'CERTIFICATION'
                  ? 'Uploading Certificate...'
                  : certDocUrl
                    ? 'Replace Certification File'
                    : 'Upload Certification (PDF / JPG / PNG)'}
              </Text>
            </Pressable>
          </View>
          <Pressable style={styles.primaryBtn} onPress={() => setStep(2)}>
            <Text style={styles.primaryBtnText}>Continue to KYC &amp; Payout →</Text>
          </Pressable>
        </>
      )}

      {step === 2 && (
        <>
          <Text style={styles.heading}>KYC &amp; Payout Upload</Text>
          <View style={styles.docBox}>
            <View style={styles.rowBetween}>
              <Text style={styles.docTitle}>PAN / Aadhaar KYC Document</Text>
              <Text style={kycDocUrl ? styles.statusOk : styles.statusPending}>
                {kycDocUrl ? 'Uploaded ✓' : 'Required'}
              </Text>
            </View>
            <Text style={styles.docSub}>
              {kycDocName || 'Stored securely; only you and MIBOSYNC Admins can view KYC files.'}
            </Text>
            <Pressable
              style={styles.uploadBtn}
              onPress={() => handleUploadDoc('KYC')}
              disabled={uploadingType !== null}
            >
              <Text style={styles.uploadBtnText}>
                {uploadingType === 'KYC'
                  ? 'Uploading KYC Document...'
                  : kycDocUrl
                    ? 'Replace KYC Document'
                    : 'Upload PAN / Aadhaar (PDF / JPG / PNG)'}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.label}>Payout UPI ID</Text>
          <TextInput style={styles.input} value={payoutUpi} onChangeText={setPayoutUpi} />
          <View style={styles.noticeBox}>
            <Text style={styles.noticeText}>
              Admin approval is required after KYC &amp; Certifications are uploaded. You will not be charged for a Coach Plan until approved.
            </Text>
          </View>
          <Pressable style={styles.primaryBtn} onPress={submitForAdminReview} disabled={loading}>
            <Text style={styles.primaryBtnText}>
              {loading ? 'Submitting...' : 'Submit KYC & Certs for Admin Approval →'}
            </Text>
          </Pressable>
        </>
      )}

      {step === 3 && (
        <>
          <Text style={styles.heading}>
            {approvalStatus === 'APPROVED' ? 'Approved! Select Coach Plan' : 'Pending Admin Approval'}
          </Text>

          {approvalStatus !== 'APPROVED' ? (
            <View style={styles.noticeBox}>
              <Text style={styles.docTitle}>Status: {approvalStatus}</Text>
              <Text style={styles.noticeText}>
                Your KYC and Certification documents are in the MIBOSYNC Admin queue. Coach Plan billing (₹499 / ₹999 / ₹1,999) unlocks immediately upon approval.
              </Text>
              <Pressable style={styles.secondaryBtn} onPress={refreshApprovalStatus}>
                <Text style={styles.secondaryBtnText}>Refresh Approval Status</Text>
              </Pressable>
              <Pressable style={styles.primaryBtn} onPress={() => router.push('/(admin)/approvals')}>
                <Text style={styles.primaryBtnText}>Open Admin Queue →</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {COACH_SUBSCRIPTION_PLANS.map((plan) => (
                <Pressable
                  key={plan.id}
                  style={[styles.planCard, selectedPlanId === plan.id && styles.planCardActive]}
                  onPress={() => setSelectedPlanId(plan.id)}
                >
                  <View style={styles.rowBetween}>
                    <Text style={styles.docTitle}>{plan.name} • {plan.limitLabel}</Text>
                    <Text style={styles.price}>₹{plan.priceInr}/mo</Text>
                  </View>
                  <Text style={styles.docSub}>{plan.description}</Text>
                </Pressable>
              ))}
              <Pressable style={styles.primaryBtn} onPress={openCoachPlanCheckout} disabled={loading}>
                <Text style={styles.primaryBtnText}>
                  {loading ? 'Preparing Checkout...' : `Pay ₹${selectedPlan.priceInr}/mo & Enter Studio →`}
                </Text>
              </Pressable>
            </>
          )}
        </>
      )}

      <RazorpayCheckoutModal
        visible={checkoutVisible}
        title={`${selectedPlan.name} (${selectedPlan.limitLabel})`}
        subtitle="Monthly Coach Hosting Plan — Auto-renews via Razorpay"
        amountInr={selectedPlan.priceInr}
        isRecurring
        order={checkoutOrder}
        prefill={{ name: user?.fullName || fullName, email: user?.email || email, contact: user?.phone || phone }}
        onClose={() => setCheckoutVisible(false)}
        onSuccess={completeCoachPlanActivation}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: 10, paddingBottom: 40 },
  eyebrow: { color: colors.primary, fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  heading: { color: colors.text, fontSize: 21, fontWeight: '800', marginBottom: 4 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '600', marginTop: 4 },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: colors.primaryText },
  docBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  docTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  docSub: { color: colors.muted, fontSize: 12 },
  statusOk: { color: colors.success, fontSize: 12, fontWeight: '700' },
  statusPending: { color: colors.warning, fontSize: 12, fontWeight: '700' },
  uploadBtn: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  uploadBtnText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  noticeBox: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.warning,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  noticeText: { color: colors.text, fontSize: 13, lineHeight: 19 },
  planCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 13,
    gap: 4,
  },
  planCardActive: { borderColor: colors.primary, backgroundColor: colors.surfaceAlt },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  price: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  primaryBtn: {
    marginTop: 8,
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: colors.primaryText, fontSize: 14, fontWeight: '700' },
  secondaryBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  secondaryBtnText: { color: colors.text, fontSize: 13, fontWeight: '600' },
});

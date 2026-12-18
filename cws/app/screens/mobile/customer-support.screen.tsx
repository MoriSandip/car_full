import React, {useState} from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,


} from 'react-native';
import { ThemedText as Text, ThemedView as View, ThemedTouchableOpacity as TouchableOpacity } from '../../components/mobile/themed';
import {launchImageLibrary} from 'react-native-image-picker';
import Feather from 'react-native-vector-icons/Feather';
import RemoteImage from '../../components/mobile/RemoteImage';
import {
  ActionButton,
  Card,
  colors,
  FormFieldError,
  InfoMessage,
  ListItemEntrance,
  ListItemTouchableOpacity,
  LoadingSkeleton,
  Page,
  PageTitle,
  TextField,
  ErrorBottomSheet,
} from '../../components/mobile/ui';
import {BottomSheet} from '../../components/bottomSheet/BottomSheet';
import {
  CustomerSupportTicket,
  useCreateSupportTicketMutation,
  useGetMyBookingsQuery,
  useGetMySupportTicketQuery,
  useGetMySupportTicketsQuery,
  useGetPublicAppSettingsQuery,
  useMarkMySupportTicketViewedMutation,
  useReplyToSupportTicketMutation,
} from '../../store/customer.api';
import {
  imageDataUrl,
  photoPickerOptions,
} from '../../utils/mobile-image';
import {useReducedMotion} from '../../components/mobile/motion';
import {useMobilePalette} from '../../theme/mobile-theme';

const categories: CustomerSupportTicket['category'][] = [
  'Booking',
  'Booking modification',
  'Location change',
  'Add-on billing',
  'Customer availability',
  'Payment',
  'Service quality',
  'Damage claim',
  'Re-service',
  'Membership',
  'Other',
];

const formatDate = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

const statusLabel = (status: CustomerSupportTicket['status']) =>
  status === 'InProgress' ? 'In progress' : status;

const errorMessage = (error: unknown) =>
  (error as {data?: {message?: string}; message?: string})?.data?.message ||
  (error as {message?: string})?.message ||
  'Please try again in a moment.';

const CustomerSupportScreen = () => {
  const reduceMotion = useReducedMotion();
  const theme = useMobilePalette();
  const [selectedId, setSelectedId] = useState('');
  const [createVisible, setCreateVisible] = useState(false);
  const [category, setCategory] =
    useState<CustomerSupportTicket['category']>('Booking');
  const [subject, setSubject] = useState('');
  const [initialMessage, setInitialMessage] = useState('');
  const [relatedBookingId, setRelatedBookingId] = useState('');
  const [evidence, setEvidence] = useState<string[]>([]);
  const [reply, setReply] = useState('');
  const [replyVisible, setReplyVisible] = useState(false);
  const [actionError, setActionError] = useState('');
  const [errorVisible, setErrorVisible] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({
    bookingId: '',
    subject: '',
    initialMessage: '',
    reply: '',
  });
  const ticketsQuery = useGetMySupportTicketsQuery();
  const bookingsQuery = useGetMyBookingsQuery();
  const publicSettingsQuery = useGetPublicAppSettingsQuery();
  const ticketQuery = useGetMySupportTicketQuery(selectedId, {
    skip: !selectedId,
  });
  const supportContact = publicSettingsQuery.data?.data.general;
  const [createTicket, createState] = useCreateSupportTicketMutation();
  const [replyToTicket, replyState] = useReplyToSupportTicketMutation();
  const [markViewed] = useMarkMySupportTicketViewedMutation();
  const tickets = ticketsQuery.data?.data ?? [];
  const bookings = bookingsQuery.data?.data ?? [];
  const supportBookings = ['Damage claim', 'Re-service'].includes(category)
    ? bookings.filter(booking => booking.status === 'Completed')
    : bookings;
  const ticket = ticketQuery.data?.data;
  const adminUpdates = ticketsQuery.data?.meta?.adminUpdates ?? 0;

  const selectTicket = (id: string) => {
    closeReplyForm();
    setSelectedId(id);
    markViewed({id})
      .unwrap()
      .catch(error => setActionError(errorMessage(error)));
  };

  const submitTicket = async () => {
    setActionError('');
    const errors = {
      bookingId:
        ['Damage claim', 'Re-service'].includes(category) && !relatedBookingId
          ? 'Choose the booking related to this request.'
          : '',
      subject:
        subject.trim().length >= 4
          ? ''
          : 'Enter a subject of at least 4 characters.',
      initialMessage:
        initialMessage.trim().length >= 2
          ? ''
          : 'Describe your issue in at least 2 characters.',
      reply: fieldErrors.reply,
    };
    setFieldErrors(errors);
    if (errors.bookingId || errors.subject || errors.initialMessage) {
      setErrorVisible(true);
      return;
    }
    try {
      const result = await createTicket({
        category,
        subject: subject.trim(),
        message: initialMessage.trim(),
        ...(relatedBookingId ? {bookingId: relatedBookingId} : {}),
        ...(evidence.length ? {evidence} : {}),
      }).unwrap();
      setSelectedId(result.data._id);
      closeCreateForm();
    } catch (error) {
      const response = error as {data?: {message?: string}};
      setActionError(
        response.data?.message || 'Could not submit your ticket. Please retry.',
      );
      setErrorVisible(true);
    }
  };

  const addDamagePhoto = async () => {
    if (evidence.length >= 2) {
      setActionError('Attach no more than two damage photos.');
      return;
    }
    const result = await launchImageLibrary(photoPickerOptions(0.7, 1600));
    if (result.didCancel) return;
    const asset = result.assets?.[0];
    if (!asset) {
      setActionError('The photo picker returned no image.');
      return;
    }
    if ((asset.fileSize ?? 0) > 5 * 1024 * 1024) {
      setActionError('Each damage photo must be 5 MB or smaller.');
      return;
    }
    try {
      const dataUrl = imageDataUrl(asset);
      const encodedLength = dataUrl.split(',')[1]?.length ?? 0;
      if (encodedLength * 0.75 > 5 * 1024 * 1024) {
        setActionError('Each damage photo must be 5 MB or smaller.');
        return;
      }
      setEvidence(current => [...current, dataUrl]);
      setActionError('');
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  const submitReply = async () => {
    if (!selectedId || !reply.trim()) {
      setFieldErrors(old => ({
        ...old,
        reply: 'Enter a reply before sending.',
      }));
      return;
    }
    setActionError('');
    setFieldErrors(old => ({...old, reply: ''}));
    try {
      await replyToTicket({id: selectedId, message: reply.trim()}).unwrap();
      closeReplyForm();
    } catch (error) {
      const response = error as {data?: {message?: string}};
      setActionError(
        response.data?.message || 'Could not send your reply. Please retry.',
      );
    }
  };

  const closeCreateForm = () => {
    setCreateVisible(false);
    setCategory('Booking');
    setSubject('');
    setInitialMessage('');
    setRelatedBookingId('');
    setEvidence([]);
    setActionError('');
    setFieldErrors({
      bookingId: '',
      subject: '',
      initialMessage: '',
      reply: '',
    });
  };
  const closeReplyForm = () => {
    setReplyVisible(false);
    setReply('');
    setActionError('');
    setFieldErrors(old => ({...old, reply: ''}));
  };

  const refresh = () => {
    if (selectedId) {
      ticketQuery.refetch();
    } else {
      ticketsQuery.refetch();
    }
  };

  return (
    <Page
      refreshControl={
        <RefreshControl
          refreshing={
            selectedId ? ticketQuery.isFetching : ticketsQuery.isFetching
          }
          onRefresh={refresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
      headerAction={
        selectedId ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Back to support tickets"
            onPress={() => {
              setReplyVisible(false);
              setSelectedId('');
              setActionError('');
            }}
            style={styles.headerAction}
          >
            <Feather name="arrow-left" size={19} color={colors.primary} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Create a support ticket"
            onPress={() => setCreateVisible(true)}
            style={styles.headerAction}
          >
            <Feather name="plus" size={20} color={colors.primary} />
          </TouchableOpacity>
        )
      }
    >
      {selectedId ? (
        <>
          {ticketQuery.isLoading ? (
            <LoadingSkeleton rows={2} />
          ) : ticketQuery.isError || !ticket ? (
            <InfoMessage
              text="Could not load this ticket. Pull down to retry."
              variant="error"
            />
          ) : (
            <>
              <PageTitle
                title={ticket.subject}
                subtitle={`${ticket.ticketNo} · ${
                  ticket.category
                } · ${statusLabel(ticket.status)}`}
              />
              {ticket.bookingId && typeof ticket.bookingId !== 'string' ? (
                <Card style={styles.bookingReferenceCard}>
                  <Text style={styles.sectionTitle}>Related booking</Text>
                  <Text style={styles.ticketMeta}>
                    {ticket.bookingId.serviceNameSnapshot || 'Wash'}
                    {ticket.bookingId.bookingDate
                      ? ` · ${new Date(
                          ticket.bookingId.bookingDate,
                        ).toLocaleDateString()}`
                      : ''}
                    {ticket.bookingId.bookingTime
                      ? ` at ${ticket.bookingId.bookingTime}`
                      : ''}
                  </Text>
                </Card>
              ) : null}
              {ticket.evidenceUrls?.length ? (
                <Card style={styles.bookingReferenceCard}>
                  <Text style={styles.sectionTitle}>Damage evidence</Text>
                  <View style={styles.evidenceList}>
                    {ticket.evidenceUrls.map((url, index) => (
                      <RemoteImage
                        key={`${url}-${index}`}
                        source={{ uri: url }}
                        accessibilityLabel={`Damage evidence ${index + 1}`}
                        style={styles.evidenceImage}
                      />
                    ))}
                  </View>
                </Card>
              ) : null}
              {actionError && !replyVisible ? (
                <InfoMessage text={actionError} variant="error" />
              ) : null}
              <View style={styles.messageList}>
                {ticket.messages.map((message, index) => (
                  <ListItemEntrance key={message._id} index={index}>
                    <Card
                    style={[
                      styles.messageCard,
                      message.senderRole === 'CUSTOMER'
                        ? styles.customerMessage
                        : styles.adminMessage,
                    ]}>
                    <View style={styles.messageMeta}>
                      <Text style={styles.messageSender}>
                        {message.senderRole === 'CUSTOMER'
                          ? 'You'
                          : 'Support team'}
                      </Text>
                      <Text style={styles.messageDate}>
                        {formatDate(message.createdAt)}
                      </Text>
                    </View>
                    <Text style={styles.messageText}>{message.message}</Text>
                    </Card>
                  </ListItemEntrance>
                ))}
              </View>
              {ticket.status === 'Closed' ? (
                <InfoMessage text="This ticket is closed. Create a new ticket if you still need help." />
              ) : (
                <Card style={styles.replyCard}>
                  <Text style={styles.sectionTitle}>Add a reply</Text>
                  <ActionButton
                    title="Write a reply"
                    variant="secondary"
                    onPress={() => {
                      setActionError('');
                      setReplyVisible(true);
                    }}
                    disabled={replyState.isLoading}
                  />
                  {ticket.status === 'Resolved' ? (
                    <Text style={styles.hint}>
                      Replying will reopen this resolved ticket.
                    </Text>
                  ) : null}
                </Card>
              )}
            </>
          )}
        </>
      ) : (
        <>
          <PageTitle
            title="Complaints & Support"
            subtitle="Create a support request and follow its replies."
          />
          {actionError ? (
            <InfoMessage text={actionError} variant="error" />
          ) : null}
          {adminUpdates > 0 ? (
            <Card style={styles.updateSummary}>
              <Feather name="bell" size={17} color={colors.primary} />
              <Text style={styles.updateSummary}>
                {adminUpdates} new support update
                {adminUpdates === 1 ? '' : 's'}
              </Text>
            </Card>
          ) : null}
          {ticketsQuery.isError ? (
            <InfoMessage
              text="Could not load your support tickets. Pull down to retry."
              variant="error"
            />
          ) : ticketsQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : tickets.length === 0 ? (
            <Card style={styles.emptyCard}>
              <Feather name="life-buoy" size={24} color={colors.primary} />
              <Text style={styles.emptyTitle}>No tickets yet</Text>
              <Text style={styles.emptyCopy}>
                Need help with a wash or your account? Start a support request.
              </Text>
              <ActionButton
                title="Create a ticket"
                onPress={() => setCreateVisible(true)}
              />
            </Card>
          ) : (
            <View style={styles.ticketList}>
              {tickets.map((item, index) => (
                <ListItemTouchableOpacity
                  key={item._id}
                  entranceIndex={index}
                  accessibilityLabel={`${item.subject}, ${statusLabel(item.status)}`}
                  onPress={() => selectTicket(item._id)}
                >
                  <Card style={styles.ticketCard}>
                    <View style={styles.ticketHeading}>
                      <Text style={styles.ticketSubject}>{item.subject}</Text>
                      <Text style={styles.ticketStatus}>
                        {statusLabel(item.status)}
                      </Text>
                    </View>
                    <Text style={styles.ticketMeta}>
                      {item.ticketNo} · {item.category}
                    </Text>
                    <Text style={styles.ticketDate}>
                      Updated {formatDate(item.lastMessageAt)}
                    </Text>
                    {item.adminLastViewedAt ? (
                      <Text style={styles.adminViewed}>Admin viewed</Text>
                    ) : null}
                    {item.lastAdminActivityAt &&
                    new Date(item.lastAdminActivityAt).getTime() >
                      new Date(item.customerLastViewedAt ?? 0).getTime() ? (
                      <Text style={styles.newUpdate}>New support update</Text>
                    ) : null}
                  </Card>
                </ListItemTouchableOpacity>
              ))}
            </View>
          )}
          {tickets.length > 0 ? (
            <ActionButton
              title="Create a ticket"
              onPress={() => setCreateVisible(true)}
              style={styles.createButton}
            />
          ) : null}
        </>
      )}
      {supportContact?.supportEmail || supportContact?.supportPhone ? (
        <Card style={styles.contactCard}>
          <Text style={styles.contactLabel}>Urgent support contact</Text>
          {supportContact.supportEmail ? (
            <Text style={styles.contactValue}>
              {supportContact.supportEmail}
            </Text>
          ) : null}
          {supportContact.supportPhone ? (
            <Text style={styles.contactValue}>
              {supportContact.supportPhone}
            </Text>
          ) : null}
        </Card>
      ) : null}

      <Modal
        visible={createVisible}
        transparent
        animationType={reduceMotion ? 'none' : 'slide'}
        onRequestClose={closeCreateForm}
      >
        <KeyboardAvoidingView
          style={styles.modalKeyboardAvoiding}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalBackdrop}>
            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={[
                styles.modalCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="none"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: theme.ink }]}>
                  New support ticket
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Close new ticket form"
                  onPress={closeCreateForm}
                >
                  <Feather name="x" size={21} color={theme.ink} />
                </TouchableOpacity>
              </View>
              <Text style={[styles.fieldLabel, { color: theme.ink }]}>
                Category
              </Text>
              <View style={styles.categoryList}>
                {categories.map(item => (
                  <TouchableOpacity
                    key={item}
                    accessibilityRole="button"
                    accessibilityState={{ selected: category === item }}
                    onPress={() => {
                      setCategory(item);
                      setFieldErrors(old => ({...old, bookingId: ''}));
                    }}
                    style={[
                      styles.categoryChip,
                      category === item && styles.categoryChipSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryText,
                        category === item && styles.categoryTextSelected,
                      ]}
                    >
                      {item}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {category === 'Add-on billing' ? (
                <Text style={styles.hint}>
                  Describe the extra work. Support will confirm the price and
                  get your approval before it is added.
                </Text>
              ) : category === 'Booking modification' ? (
                <Text style={styles.hint}>
                  Request a package or booking change. The booking stays
                  unchanged until support confirms it.
                </Text>
              ) : category === 'Location change' ? (
                <Text style={styles.hint}>
                  Request a service-location change. It will not be changed
                  until support confirms worker coverage and approves it.
                </Text>
              ) : category === 'Damage claim' ? (
                <Text style={styles.hint}>
                  Link the booking and attach up to two photos. Support will
                  review the evidence before deciding next steps.
                </Text>
              ) : category === 'Re-service' ? (
                <Text style={styles.hint}>
                  Link the completed booking and describe what was missed.
                  Support will review before scheduling a re-service.
                </Text>
              ) : null}
              <Text style={[styles.fieldLabel, { color: theme.ink }]}>
                Subject
              </Text>
              <TextField
                accessibilityLabel="Ticket subject"
                label={null}
                placeholder="What do you need help with?"
                value={subject}
                onChangeText={value => {
                  setSubject(value);
                  setFieldErrors(old => ({...old, subject: ''}));
                }}
                maxLength={120}
                invalid={Boolean(fieldErrors.subject)}
                error={fieldErrors.subject}
              />
              <Text style={[styles.fieldLabel, { color: theme.ink }]}>
                Related booking
                {['Damage claim', 'Re-service'].includes(category)
                  ? ' (required)'
                  : ' (optional)'}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.bookingChipList}
              >
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ selected: !relatedBookingId }}
                  onPress={() => {
                    setRelatedBookingId('');
                    setFieldErrors(old => ({...old, bookingId: ''}));
                  }}
                  style={[
                    styles.categoryChip,
                    !relatedBookingId && styles.categoryChipSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.categoryText,
                      !relatedBookingId && styles.categoryTextSelected,
                    ]}
                  >
                    None
                  </Text>
                </TouchableOpacity>
                {supportBookings.slice(0, 20).map(booking => (
                  <TouchableOpacity
                    key={booking._id}
                    accessibilityRole="button"
                    accessibilityState={{
                      selected: relatedBookingId === booking._id,
                    }}
                    onPress={() => {
                      setRelatedBookingId(booking._id);
                      setFieldErrors(old => ({...old, bookingId: ''}));
                    }}
                    style={[
                      styles.categoryChip,
                      relatedBookingId === booking._id &&
                        styles.categoryChipSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryText,
                        relatedBookingId === booking._id &&
                          styles.categoryTextSelected,
                      ]}
                      numberOfLines={1}
                    >
                      {booking.serviceNameSnapshot} ·{' '}
                      {new Date(booking.bookingDate).toLocaleDateString()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <FormFieldError message={fieldErrors.bookingId} />
              {bookingsQuery.isError ? (
                <Text style={styles.bookingError}>
                  Could not load bookings; the ticket can still be submitted.
                </Text>
              ) : null}
              {category === 'Damage claim' ? (
                <>
                  <Text style={[styles.fieldLabel, { color: theme.ink }]}>
                    Damage photos (up to 2)
                  </Text>
                  <ActionButton
                    title="Add damage photo"
                    variant="secondary"
                    onPress={addDamagePhoto}
                    disabled={evidence.length >= 2}
                  />
                  <View style={styles.evidenceList}>
                    {evidence.map((image, index) => (
                      <View
                        key={`${index}-${image.length}`}
                        style={styles.evidenceItem}
                      >
                        <RemoteImage
                          source={{ uri: image }}
                          accessibilityLabel={`Selected damage photo ${
                            index + 1
                          }`}
                          style={styles.evidenceImage}
                        />
                        <TouchableOpacity
                          accessibilityRole="button"
                          onPress={() =>
                            setEvidence(current =>
                              current.filter(
                                (_, itemIndex) => itemIndex !== index,
                              ),
                            )
                          }
                        >
                          <Text style={styles.removeEvidence}>Remove</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                  <Text style={styles.hint}>
                    JPEG, PNG, or WebP; 5 MB per photo.
                  </Text>
                </>
              ) : null}
              <Text style={[styles.fieldLabel, { color: theme.ink }]}>
                Message
              </Text>
              <TextField
                accessibilityLabel="Describe your issue"
                label={null}
                placeholder="Share the details..."
                value={initialMessage}
                onChangeText={value => {
                  setInitialMessage(value);
                  setFieldErrors(old => ({...old, initialMessage: ''}));
                }}
                multiline
                maxLength={4000}
                textAlignVertical="top"
                style={styles.textArea}
                invalid={Boolean(fieldErrors.initialMessage)}
                error={fieldErrors.initialMessage}
              />
              {actionError ? (
                <InfoMessage text={actionError} variant="error" />
              ) : null}
              <ActionButton
                title={
                  createState.isLoading ? 'Submitting...' : 'Submit ticket'
                }
                onPress={submitTicket}
                disabled={
                  createState.isLoading
                }
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      {replyVisible && ticket && ticket.status !== 'Closed' ? (
        <BottomSheet
          visible={replyVisible}
          setVisible={closeReplyForm}>
          <ScrollView
            style={styles.replySheetScroll}
            contentContainerStyle={styles.replySheetContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            showsVerticalScrollIndicator={false}>
            <View style={styles.replySheetHeader}>
              <View style={styles.replySheetHeading}>
                <Text style={styles.sectionTitle}>Reply to support ticket</Text>
                <Text style={styles.hint}>
                  {ticket.ticketNo} · {ticket.subject}
                </Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close reply form"
                onPress={closeReplyForm}
                style={styles.replySheetClose}>
                <Feather name="x" size={19} color={theme.muted} />
              </TouchableOpacity>
            </View>
            {actionError ? (
              <InfoMessage text={actionError} variant="error" />
            ) : null}
            <TextField
              accessibilityLabel="Your reply"
              placeholder="Write your reply..."
              value={reply}
              onChangeText={value => {
                setReply(value);
                setFieldErrors(old => ({...old, reply: ''}));
              }}
              multiline
              maxLength={4000}
              textAlignVertical="top"
              style={styles.textArea}
              invalid={Boolean(fieldErrors.reply)}
              error={fieldErrors.reply}
            />
            <ActionButton
              title={replyState.isLoading ? 'Sending...' : 'Send reply'}
              onPress={submitReply}
              disabled={replyState.isLoading || !reply.trim()}
            />
            {ticket.status === 'Resolved' ? (
              <Text style={styles.hint}>
                Replying will reopen this resolved ticket.
              </Text>
            ) : null}
          </ScrollView>
        </BottomSheet>
      ) : null}
      <ErrorBottomSheet
        visible={errorVisible}
        errors={[
          ...Object.values(fieldErrors).filter(Boolean),
          ...(actionError ? [actionError] : []),
        ]}
        onClose={() => setErrorVisible(false)}
      />
    </Page>
  );
};

const styles = StyleSheet.create({
  headerAction: {
    alignItems: 'center',
    backgroundColor: '#E6F3F4',
    borderRadius: 12,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  messageList: {gap: 12},
  bookingReferenceCard: {gap: 5},
  evidenceList: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  evidenceItem: {alignItems: 'center', gap: 4},
  evidenceImage: {borderRadius: 8, height: 72, width: 96},
  removeEvidence: {color: colors.danger, fontSize: 11, fontWeight: '600'},
  messageCard: {padding: 14, width: '92%'},
  customerMessage: {alignSelf: 'flex-end', backgroundColor: '#E6F3F4'},
  adminMessage: {alignSelf: 'flex-start'},
  messageMeta: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  messageSender: {color: '#172B3A', fontSize: 12, fontWeight: '700'},
  messageDate: {color: colors.muted, fontSize: 10},
  messageText: {color: '#172B3A', fontSize: 14, lineHeight: 20},
  replyCard: {gap: 12, marginTop: 16},
  replySheetScroll: {
    flexGrow: 0,
    maxHeight: '100%',
    backgroundColor: colors.surface,
  },
  replySheetContent: {
    gap: 14,
    padding: 20,
    paddingBottom: 28,
    backgroundColor: colors.surface,
  },
  replySheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  replySheetHeading: {flex: 1, gap: 4},
  replySheetClose: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
  },
  sectionTitle: {color: '#172B3A', fontSize: 16, fontWeight: '700'},
  textArea: {minHeight: 96, paddingTop: 12},
  hint: {color: colors.muted, fontSize: 12},
  emptyCard: {alignItems: 'center', gap: 12, padding: 22},
  emptyTitle: {color: '#172B3A', fontSize: 17, fontWeight: '700'},
  emptyCopy: {color: colors.muted, lineHeight: 20, textAlign: 'center'},
  updateSummary: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    padding: 12,
  },
  updateSummaryText: {color: colors.primaryDark, fontSize: 13, fontWeight: '700'},
  ticketList: {gap: 12},
  ticketCard: {gap: 8, padding: 16},
  ticketHeading: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
  },
  ticketSubject: {color: '#172B3A', flex: 1, fontSize: 15, fontWeight: '700'},
  ticketStatus: {color: colors.primary, fontSize: 11, fontWeight: '700'},
  ticketMeta: {color: colors.muted, fontSize: 12},
  ticketDate: {color: colors.muted, fontSize: 11},
  adminViewed: {color: colors.primary, fontSize: 11, fontWeight: '700'},
  newUpdate: {color: '#A15C00', fontSize: 11, fontWeight: '700'},
  createButton: {marginTop: 16},
  contactCard: {gap: 5, marginTop: 16},
  contactLabel: {color: '#172B3A', fontSize: 13, fontWeight: '700'},
  contactValue: {color: colors.primaryDark, fontSize: 13},
  modalBackdrop: {
    backgroundColor: 'rgba(23, 43, 58, 0.45)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalKeyboardAvoiding: {flex: 1},
  modalScroll: {flexGrow: 0, maxHeight: '90%'},
  modalCard: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    gap: 12,
    padding: 20,
    paddingBottom: 32,
    borderWidth: 1,
  },
  modalHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  modalTitle: {color: '#172B3A', fontSize: 18, fontWeight: '700'},
  fieldLabel: {color: '#172B3A', fontSize: 13, fontWeight: '600'},
  categoryList: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  bookingChipList: {alignItems: 'center', gap: 8},
  bookingError: {color: colors.danger, fontSize: 11, lineHeight: 16},
  categoryChip: {
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  categoryChipSelected: {
    backgroundColor: '#E6F3F4',
    borderColor: colors.primary,
  },
  categoryText: {color: colors.muted, fontSize: 12},
  categoryTextSelected: {color: colors.primary, fontWeight: '700'},
});

export default CustomerSupportScreen;

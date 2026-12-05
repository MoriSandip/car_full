import React, {useMemo, useState} from 'react';
import {
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import {
  ActionButton,
  Card,
  colors,
  FilterBottomSheet,
  InfoMessage,
  LoadingSkeleton,
  Page,
  PageTitle,
  SearchFilterBar,
} from '../../components/mobile/ui';
import {
  canManageAdminModule,
  canViewAdminModule,
  useGetAdminComplaintQuery,
  useGetAdminComplaintsQuery,
  useGetMyAdminAccessQuery,
  useMarkAdminComplaintViewedMutation,
  useReplyToAdminComplaintMutation,
  useUpdateAdminComplaintMutation,
} from '../../store/admin.api';
import type {
  AdminComplaint,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
} from '../../store/admin.api';
import {TextField} from '../../components/mobile/ui';

const statuses: Array<ComplaintStatus | 'all'> = [
  'all',
  'Open',
  'InProgress',
  'Resolved',
  'Closed',
];
const categories: Array<ComplaintCategory | 'all'> = [
  'all',
  'Booking',
  'Payment',
  'Service quality',
  'Membership',
  'Other',
];
const priorities: ComplaintPriority[] = ['Low', 'Normal', 'High'];

const errorText = (error: unknown) => {
  const value = error as {data?: {message?: string}; message?: string};
  return value.data?.message || value.message || 'Support operation failed.';
};

const statusLabel = (status: ComplaintStatus) =>
  status === 'InProgress' ? 'In progress' : status;
const customerOf = (ticket: AdminComplaint) =>
  typeof ticket.customerId === 'string' ? undefined : ticket.customerId;
const bookingOf = (ticket: AdminComplaint) =>
  !ticket.bookingId || typeof ticket.bookingId === 'string'
    ? undefined
    : ticket.bookingId;
const dateTime = (value: string) =>
  new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

const AdminComplaintsScreen = () => {
  const accessQuery = useGetMyAdminAccessQuery();
  const access = accessQuery.data?.data;
  const canView = canViewAdminModule(access, 'support');
  const canManage = canManageAdminModule(access, 'support');
  const supportReadOnly =
    access?.supportMode === true &&
    !(access.supportEditAllowed === true && access.supportPage === 'support');
  const [selectedId, setSelectedId] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ComplaintStatus | 'all'>('all');
  const [category, setCategory] = useState<ComplaintCategory | 'all'>('all');
  const [draftStatus, setDraftStatus] = useState(status);
  const [draftCategory, setDraftCategory] = useState(category);
  const [filterVisible, setFilterVisible] = useState(false);
  const [reply, setReply] = useState('');
  const [ticketStatus, setTicketStatus] = useState<ComplaintStatus>('Open');
  const [priority, setPriority] = useState<ComplaintPriority>('Normal');
  const [actionError, setActionError] = useState('');
  const [page, setPage] = useState(1);
  const params = useMemo(
    () => ({
      page,
      limit: 20,
      ...(status !== 'all' ? {status} : {}),
      ...(category !== 'all' ? {category} : {}),
      ...(search.trim() ? {search: search.trim()} : {}),
    }),
    [category, page, search, status],
  );
  const ticketsQuery = useGetAdminComplaintsQuery(params, {skip: !canView});
  const ticketQuery = useGetAdminComplaintQuery(selectedId, {
    skip: !selectedId || !canView,
  });
  const [markViewed, markViewedState] = useMarkAdminComplaintViewedMutation();
  const [replyToTicket, replyState] = useReplyToAdminComplaintMutation();
  const [updateTicket, updateState] = useUpdateAdminComplaintMutation();
  const tickets = ticketsQuery.data?.data.data ?? [];
  const ticket = ticketQuery.data?.data;
  const meta = ticketsQuery.data?.data.meta;

  const selectTicket = async (item: AdminComplaint) => {
    setSelectedId(item._id);
    setTicketStatus(item.status);
    setPriority(item.priority);
    setReply('');
    setActionError('');
    if (supportReadOnly) return;
    try {
      await markViewed(item._id).unwrap();
    } catch (error) {
      setActionError(errorText(error));
    }
  };

  const sendReply = async () => {
    if (!selectedId || !reply.trim() || !canManage || supportReadOnly) return;
    setActionError('');
    try {
      await replyToTicket({
        id: selectedId,
        message: reply.trim(),
        status: ticketStatus,
        priority,
      }).unwrap();
      setReply('');
    } catch (error) {
      setActionError(errorText(error));
    }
  };

  const saveTicket = async () => {
    if (!selectedId || !canManage || supportReadOnly) return;
    setActionError('');
    try {
      await updateTicket({
        id: selectedId,
        status: ticketStatus,
        priority,
      }).unwrap();
    } catch (error) {
      setActionError(errorText(error));
    }
  };

  const backToTickets = () => {
    setSelectedId('');
    setReply('');
    setActionError('');
  };

  if (accessQuery.isLoading) {
    return (
      <Page>
        <PageTitle title="Complaints & Support" />
        <LoadingSkeleton rows={3} />
      </Page>
    );
  }

  if (accessQuery.isError) {
    return (
      <Page>
        <PageTitle title="Complaints & Support" />
        <InfoMessage
          text="Administrator access could not be verified."
          variant="error"
        />
        <ActionButton
          title="Retry"
          onPress={() => accessQuery.refetch()}
          variant="secondary"
        />
      </Page>
    );
  }

  if (!canView) {
    return (
      <Page>
        <PageTitle title="Complaints & Support" />
        <InfoMessage text="Your administrator role does not have permission to view support tickets." />
      </Page>
    );
  }

  return (
    <Page
      refreshControl={
        <RefreshControl
          refreshing={
            selectedId ? ticketQuery.isFetching : ticketsQuery.isFetching
          }
          onRefresh={() => {
            if (selectedId) ticketQuery.refetch();
            else ticketsQuery.refetch();
          }}
          tintColor={colors.primary}
        />
      }
      headerAction={
        selectedId ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to support tickets"
            onPress={backToTickets}
            style={styles.headerAction}>
            <Feather name="arrow-left" size={19} color={colors.primary} />
          </Pressable>
        ) : undefined
      }>
      {selectedId ? (
        <TicketDetails
          ticket={ticket}
          isLoading={ticketQuery.isLoading}
          isError={ticketQuery.isError}
          canManage={canManage && !supportReadOnly}
          ticketStatus={ticketStatus}
          setTicketStatus={setTicketStatus}
          priority={priority}
          setPriority={setPriority}
          reply={reply}
          setReply={setReply}
          actionError={actionError}
          saving={updateState.isLoading}
          sending={replyState.isLoading}
          markingViewed={markViewedState.isLoading}
          onSave={saveTicket}
          onReply={sendReply}
        />
      ) : (
        <>
          <PageTitle
            title={`Complaints & Support${meta ? ` (${meta.total})` : ''}`}
            subtitle="Review customer requests, reply and manage ticket status."
          />
          {meta?.unread ? (
            <View style={styles.newCount}>
              <Text style={styles.newCountText}>{meta.unread} new complaints</Text>
            </View>
          ) : null}
          <SearchFilterBar
            value={search}
            onChangeText={value => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Search ticket, subject, customer"
            filterAccessibilityLabel="Filter complaints"
            hasActiveFilters={status !== 'all' || category !== 'all'}
            onFilterPress={() => {
              setDraftStatus(status);
              setDraftCategory(category);
              setFilterVisible(true);
            }}
          />
          {ticketsQuery.isError ? (
            <InfoMessage
              text="Could not load support tickets. Pull down to retry."
              variant="error"
            />
          ) : ticketsQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : tickets.length ? (
            tickets.map(item => (
              <Pressable
                key={item._id}
                accessibilityRole="button"
                accessibilityLabel={`${item.subject}, ${statusLabel(item.status)}${
                  item.isNewForAdmin ? ', new complaint' : ''
                }`}
                onPress={() => selectTicket(item)}>
                <Card style={styles.ticketCard}>
                  <View style={styles.ticketHeading}>
                    <Text style={styles.subject}>{item.subject}</Text>
                    <View style={styles.badges}>
                      {item.isNewForAdmin ? (
                        <Text style={styles.newBadge}>New complaint</Text>
                      ) : null}
                      <Text style={styles.statusBadge}>
                        {statusLabel(item.status)}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.metaText}>
                    {item.ticketNo} · {item.category} · {item.priority}
                  </Text>
                  <Text style={styles.metaText}>
                    {customerOf(item)?.name || 'Customer'}
                    {customerOf(item)?.email
                      ? ` · ${customerOf(item)?.email}`
                      : ''}
                  </Text>
                  <Text style={styles.metaText}>
                    Updated {dateTime(item.lastMessageAt)}
                  </Text>
                </Card>
              </Pressable>
            ))
          ) : (
            <Card style={styles.emptyCard}>
              <Feather name="life-buoy" size={23} color={colors.primary} />
              <Text style={styles.subject}>No matching tickets</Text>
            </Card>
          )}
          {meta && meta.totalPages > 1 ? (
            <View style={styles.pager}>
              <ActionButton
                title="Previous"
                variant="secondary"
                disabled={page <= 1 || ticketsQuery.isFetching}
                onPress={() => setPage(current => current - 1)}
              />
              <Text style={styles.metaText}>
                Page {page} of {meta.totalPages}
              </Text>
              <ActionButton
                title="Next"
                variant="secondary"
                disabled={page >= meta.totalPages || ticketsQuery.isFetching}
                onPress={() => setPage(current => current + 1)}
              />
            </View>
          ) : null}
          <FilterBottomSheet
            visible={filterVisible}
            setVisible={setFilterVisible}
            title="Filter support tickets"
            subtitle="Choose ticket status and category"
            groups={[
              {
                key: 'status',
                title: 'Status',
                value: draftStatus,
                defaultValue: 'all',
                options: statuses.map(value => ({
                  value,
                  label: value === 'all' ? 'All statuses' : statusLabel(value),
                })),
                onChange: value => setDraftStatus(value as typeof status),
              },
              {
                key: 'category',
                title: 'Category',
                value: draftCategory,
                defaultValue: 'all',
                options: categories.map(value => ({
                  value,
                  label: value === 'all' ? 'All categories' : value,
                })),
                onChange: value => setDraftCategory(value as typeof category),
              },
            ]}
            onApply={() => {
              setStatus(draftStatus);
              setCategory(draftCategory);
              setPage(1);
            }}
          />
        </>
      )}
    </Page>
  );
};

const TicketDetails = ({
  ticket,
  isLoading,
  isError,
  canManage,
  ticketStatus,
  setTicketStatus,
  priority,
  setPriority,
  reply,
  setReply,
  actionError,
  saving,
  sending,
  markingViewed,
  onSave,
  onReply,
}: {
  ticket?: AdminComplaint;
  isLoading: boolean;
  isError: boolean;
  canManage: boolean;
  ticketStatus: ComplaintStatus;
  setTicketStatus: (value: ComplaintStatus) => void;
  priority: ComplaintPriority;
  setPriority: (value: ComplaintPriority) => void;
  reply: string;
  setReply: (value: string) => void;
  actionError: string;
  saving: boolean;
  sending: boolean;
  markingViewed: boolean;
  onSave: () => void;
  onReply: () => void;
}) => (
  <>
    {isLoading ? <LoadingSkeleton rows={3} /> : null}
    {isError || (!isLoading && !ticket) ? (
      <InfoMessage
        text="Could not load this ticket. Pull down to retry."
        variant="error"
      />
    ) : ticket ? (
      <>
        <PageTitle
          title={ticket.subject}
          subtitle={`${ticket.ticketNo} · ${ticket.category} · ${statusLabel(ticket.status)}`}
        />
        {actionError ? <InfoMessage text={actionError} variant="error" /> : null}
        {markingViewed ? (
          <Text style={styles.metaText}>Marking this complaint as viewed…</Text>
        ) : null}
        <Card style={styles.customerCard}>
          <Text style={styles.customerName}>
            {customerOf(ticket)?.name || 'Customer'}
          </Text>
          {customerOf(ticket)?.email ? (
            <Text style={styles.metaText}>{customerOf(ticket)?.email}</Text>
          ) : null}
          {customerOf(ticket)?.phone ? (
            <Text style={styles.metaText}>{customerOf(ticket)?.phone}</Text>
          ) : null}
          {bookingOf(ticket) ? (
            <Text style={styles.metaText}>
              Booking: {bookingOf(ticket)?.serviceNameSnapshot || 'Wash'}
              {bookingOf(ticket)?.bookingDate
                ? ` · ${bookingOf(ticket)?.bookingDate}`
                : ''}
            </Text>
          ) : null}
        </Card>
        {ticket.messages.map(message => (
          <Card
            key={message._id}
            style={[
              styles.messageCard,
              message.senderRole === 'ADMIN'
                ? styles.adminMessage
                : styles.customerMessage,
            ]}>
            <View style={styles.messageTop}>
              <Text style={styles.messageSender}>
                {message.senderRole === 'ADMIN'
                  ? 'Support team'
                  : customerOf(ticket)?.name || 'Customer'}
              </Text>
              <Text style={styles.messageDate}>{dateTime(message.createdAt)}</Text>
            </View>
            <Text style={styles.messageText}>{message.message}</Text>
          </Card>
        ))}
        {canManage ? (
          <Card style={styles.controlsCard}>
            <Text style={styles.sectionTitle}>Ticket status</Text>
            <View style={styles.choiceRow}>
              {statuses
                .filter(
                  (value): value is ComplaintStatus => value !== 'all',
                )
                .map(value => (
                  <Choice
                    key={value}
                    label={statusLabel(value)}
                    selected={ticketStatus === value}
                    onPress={() => setTicketStatus(value)}
                  />
                ))}
            </View>
            <Text style={styles.sectionTitle}>Priority</Text>
            <View style={styles.choiceRow}>
              {priorities.map(value => (
                <Choice
                  key={value}
                  label={value}
                  selected={priority === value}
                  onPress={() => setPriority(value)}
                />
              ))}
            </View>
            <ActionButton
              title={saving ? 'Saving…' : 'Save status & priority'}
              onPress={onSave}
              disabled={saving}
            />
          </Card>
        ) : (
          <InfoMessage
            text="Your role has view-only access to complaints."
            variant="info"
          />
        )}
        {canManage ? (
          ticket.status === 'Closed' ? (
            <InfoMessage text="This ticket is closed and cannot receive replies." />
          ) : (
            <Card style={styles.controlsCard}>
              <Text style={styles.sectionTitle}>Reply to customer</Text>
              <TextField
                accessibilityLabel="Reply to customer"
                value={reply}
                onChangeText={setReply}
                placeholder="Write a reply"
                multiline
                maxLength={4000}
                textAlignVertical="top"
                style={styles.replyField}
              />
              <ActionButton
                title={sending ? 'Sending…' : 'Send reply'}
                onPress={onReply}
                disabled={sending || !reply.trim()}
              />
            </Card>
          )
        ) : null}
      </>
    ) : null}
  </>
);

const Choice = ({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{selected}}
    onPress={onPress}
    style={[styles.choice, selected && styles.choiceSelected]}>
    <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>
      {label}
    </Text>
  </Pressable>
);

const styles = StyleSheet.create({
  headerAction: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
    backgroundColor: colors.paleBlue,
  },
  newCount: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#FDECEC',
  },
  newCountText: {fontSize: 11, fontWeight: '800', color: colors.danger},
  ticketCard: {gap: 7, borderRadius: 16},
  ticketHeading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  subject: {flex: 1, fontSize: 14, fontWeight: '800', color: colors.ink},
  badges: {alignItems: 'flex-end', gap: 5},
  newBadge: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: '#FDECEC',
    color: colors.danger,
    fontSize: 10,
    fontWeight: '800',
    overflow: 'hidden',
  },
  statusBadge: {fontSize: 11, fontWeight: '700', color: colors.primaryDark},
  metaText: {fontSize: 11, lineHeight: 16, color: colors.muted},
  emptyCard: {alignItems: 'center', gap: 10, paddingVertical: 25},
  pager: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  customerCard: {gap: 5},
  customerName: {fontSize: 14, fontWeight: '800', color: colors.ink},
  messageCard: {gap: 8, maxWidth: '92%'},
  adminMessage: {alignSelf: 'flex-end', backgroundColor: '#EDF7F8'},
  customerMessage: {alignSelf: 'flex-start', backgroundColor: colors.white},
  messageTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  messageSender: {fontSize: 11, fontWeight: '800', color: colors.primaryDark},
  messageDate: {fontSize: 9, color: colors.muted},
  messageText: {fontSize: 13, lineHeight: 19, color: colors.ink},
  controlsCard: {gap: 12},
  sectionTitle: {fontSize: 14, fontWeight: '800', color: colors.ink},
  choiceRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 7},
  choice: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  choiceSelected: {borderColor: colors.primary, backgroundColor: colors.paleBlue},
  choiceText: {fontSize: 11, fontWeight: '700', color: colors.muted},
  choiceTextSelected: {color: colors.primaryDark},
  replyField: {minHeight: 100, paddingTop: 12},
});

export default AdminComplaintsScreen;

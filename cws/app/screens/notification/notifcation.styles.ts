import {StyleSheet} from 'react-native';
import {scale} from '../../theme/scale';
import type {MobilePalette} from '../../theme/mobile-theme';

export const createStyles = (theme: MobilePalette, unRead = false) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.canvas,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: scale(12),
      paddingHorizontal: scale(18),
      paddingTop: scale(10),
      paddingBottom: scale(18),
    },
    backButton: {
      width: scale(44),
      height: scale(44),
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: scale(14),
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surface,
    },
    headerText: {
      flex: 1,
      gap: scale(4),
    },
    title: {
      color: theme.ink,
      fontSize: scale(24),
      fontWeight: '800',
      letterSpacing: -0.5,
    },
    subtitle: {
      color: theme.muted,
      fontSize: scale(12),
    },
    unreadCount: {
      paddingHorizontal: scale(10),
      paddingVertical: scale(6),
      borderRadius: scale(20),
      backgroundColor: theme.primarySoft,
    },
    unreadCountText: {
      color: theme.primaryDark,
      fontSize: scale(12),
      fontWeight: '700',
    },
    main: {
      flex: 1,
    },
    markAllRead: {
      alignSelf: 'flex-end',
      flexDirection: 'row',
      alignItems: 'center',
      gap: scale(8),
      marginHorizontal: scale(18),
      marginBottom: scale(10),
      paddingHorizontal: scale(12),
      paddingVertical: scale(10),
      borderRadius: scale(12),
      backgroundColor: theme.primarySoft,
    },
    markAllReadText: {
      color: theme.primaryDark,
      fontSize: scale(12),
      fontWeight: '700',
    },
    listContent: {
      paddingHorizontal: scale(18),
      paddingTop: scale(4),
      paddingBottom: scale(24),
    },
    emptyLoader: {
      marginTop: scale(40),
    },
    emptyContent: {
      flexGrow: 1,
      justifyContent: 'center',
      paddingHorizontal: scale(24),
      paddingBottom: scale(32),
    },
    emptyState: {
      alignItems: 'center',
      gap: scale(8),
    },
    emptyIcon: {
      width: scale(58),
      height: scale(58),
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: scale(4),
      borderRadius: scale(20),
      backgroundColor: theme.primarySoft,
    },
    emptyTitle: {
      color: theme.ink,
      fontSize: scale(16),
      fontWeight: '800',
      textAlign: 'center',
    },
    emptyMessage: {
      color: theme.muted,
      fontSize: scale(14),
      lineHeight: scale(20),
      textAlign: 'center',
    },
    listFooter: {
      paddingVertical: scale(16),
    },
    notificationContainer: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      columnGap: scale(12),
      marginBottom: scale(10),
      paddingHorizontal: scale(14),
      paddingVertical: scale(14),
      borderWidth: 1,
      borderColor: unRead ? theme.borderStrong : theme.border,
      borderRadius: scale(18),
      backgroundColor: unRead ? theme.surface : theme.surfaceMuted,
    },
    notificationTitle: {
      flex: 1,
      flexShrink: 1,
      color: theme.ink,
      fontSize: scale(14),
      fontWeight: '800',
    },
    notificationText: {
      color: theme.muted,
      fontSize: scale(13),
      lineHeight: scale(20),
    },
    textContainer: {
      flex: 1,
      flexShrink: 1,
      gap: scale(6),
    },
    iconContainer: {
      height: scale(44),
      width: scale(44),
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: scale(14),
      backgroundColor: unRead ? theme.primarySoft : theme.canvas,
    },
    notificationHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: scale(6),
    },
    notificationMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: scale(6),
    },
    notificationTime: {
      color: theme.muted,
      fontSize: scale(10),
    },
    badge: {
      height: scale(8),
      width: scale(8),
      borderRadius: scale(4),
      backgroundColor: theme.primary,
    },
    chevron: {
      alignSelf: 'center',
    },
  });

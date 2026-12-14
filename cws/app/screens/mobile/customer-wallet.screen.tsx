import React, {useCallback, useRef, useState} from 'react';
<<<<<<< HEAD
import {Linking,  StyleSheet,   } from 'react-native';
import { ThemedText as Text, ThemedView as View, ThemedPressable as Pressable, ThemedTextInput as TextInput } from '../../components/mobile/themed';
=======
import {Linking, Pressable, StyleSheet, Text, View} from 'react-native';
>>>>>>> 85c1ddb (new_Changes)
import {useFocusEffect} from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import {
  ActionButton,
  Card,
  colors,
  InfoMessage,
  ListItemEntrance,
  Page,
  TextField,
} from '../../components/mobile/ui';
import {
  useCreateWalletRechargeCheckoutMutation,
  useGetMyWalletQuery,
  useRedeemWalletLoyaltyPointsMutation,
} from '../../store/customer.api';
import {savePendingStripePayment} from '../../store/pending-payment';

const money = (value: number) =>
  `₹${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const errorMessage = (error: unknown) =>
  (error as {data?: {message?: string}})?.data?.message ||
  'Please try again in a moment.';

const CustomerWalletScreen = () => {
  const pendingRedemption = useRef<{points: string; requestId: string} | null>(null);
  const [amount, setAmount] = useState('500');
  const [points, setPoints] = useState('');
  const [walletError, setWalletError] = useState('');
  const walletQuery = useGetMyWalletQuery();
  const refetchWallet = walletQuery.refetch;
  const [startRecharge, rechargeState] = useCreateWalletRechargeCheckoutMutation();
  const [redeemPoints, redeemState] = useRedeemWalletLoyaltyPointsMutation();
  const wallet = walletQuery.data?.data;

  useFocusEffect(
    useCallback(() => {
      refetchWallet();
    }, [refetchWallet]),
  );

  const recharge = async () => {
    setWalletError('');
    const rechargeAmount = Number(amount);
    if (!Number.isFinite(rechargeAmount) || rechargeAmount < 100 || rechargeAmount > 50000) {
      setWalletError('Recharge between ₹100 and ₹50,000.');
      return;
    }
    try {
      const result = await startRecharge({amount: rechargeAmount}).unwrap();
      if (result.data.alreadyPaid) {
        await refetchWallet();
        setWalletError('This wallet recharge is already complete.');
        return;
      }
      if (!result.data.url) {
        throw new Error('Checkout URL is unavailable.');
      }
      await savePendingStripePayment({
        sessionId: result.data.sessionId,
        kind: 'wallet',
      });
      await Linking.openURL(result.data.url);
    } catch (error) {
      setWalletError(errorMessage(error));
    }
  };

  const redeem = async () => {
    setWalletError('');
    const pointCount = Number(points);
    if (!Number.isInteger(pointCount) || pointCount < 1) {
      setWalletError('Enter a whole number of points to convert.');
      return;
    }
    const requestId =
      pendingRedemption.current?.points === points
        ? pendingRedemption.current.requestId
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    pendingRedemption.current = {points, requestId};
    try {
      await redeemPoints({points: pointCount, requestId}).unwrap();
      setPoints('');
      pendingRedemption.current = null;
      await refetchWallet();
    } catch (error) {
      setWalletError(errorMessage(error));
    }
  };

  return (
    <Page>
      <View style={styles.header}>
        <Text style={styles.title}>My wallet</Text>
        <Text style={styles.copy}>
          Recharge securely and use the full available balance for an eligible booking.
        </Text>
      </View>
      {walletQuery.isError || walletError ? (
        <InfoMessage
          text={walletError || 'Wallet details could not be loaded. Pull down to retry.'}
          variant="error"
        />
      ) : null}
      <Card style={styles.balanceCard}>
        <View style={styles.balanceIcon}>
          <Feather name="credit-card" size={20} color={colors.primary} />
        </View>
        <Text style={styles.label}>Available balance</Text>
        <Text style={styles.balance}>{wallet ? money(wallet.balance) : '—'}</Text>
      </Card>
      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Loyalty points</Text>
        <Text style={styles.points}>{wallet?.loyaltyPoints ?? '—'}</Text>
        <Text style={styles.copy}>
          Earn 1 point per ₹100 actually paid. Convert 1 point to ₹1 wallet credit.
        </Text>
        <TextField
          accessibilityLabel="Loyalty points to convert"
          value={points}
          onChangeText={setPoints}
          keyboardType="number-pad"
          placeholder="Points to convert"
          style={styles.input}
        />
        <ActionButton
          title={redeemState.isLoading ? 'Converting…' : 'Convert points'}
          onPress={redeem}
          disabled={redeemState.isLoading || !wallet?.loyaltyPoints}
        />
      </Card>
      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Recharge wallet</Text>
        <Text style={styles.copy}>Choose an amount from ₹100 to ₹50,000.</Text>
        <TextField
          accessibilityLabel="Recharge amount"
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="Amount in rupees"
          style={styles.input}
        />
        <ActionButton
          title={rechargeState.isLoading ? 'Opening secure checkout…' : 'Recharge with Stripe'}
          onPress={recharge}
          disabled={rechargeState.isLoading}
        />
      </Card>
      <Card style={styles.card}>
        <View style={styles.activityHeading}>
          <Text style={styles.cardTitle}>Wallet activity</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh wallet activity"
            onPress={() => refetchWallet()}
            disabled={walletQuery.isFetching}
            style={styles.refreshButton}>
            <Feather name="refresh-cw" size={17} color={colors.primary} />
          </Pressable>
        </View>
        {walletQuery.isLoading ? (
          <Text style={styles.copy}>Loading wallet activity…</Text>
        ) : wallet?.transactions.length ? (
<<<<<<< HEAD
          wallet.transactions.map(transaction => (
            <View key={transaction._id} style={styles.transaction}>
              <View style={styles.transaction}>
                <Text style={styles.transactionTitle}>{transaction.description}</Text>
                <Text style={styles.copy}>
                  {new Date(transaction.createdAt).toLocaleString('en-IN')}
                </Text>
              </View>
              <View style={styles.transactionAmount}>
                <Text style={styles.amount}>
                  {transaction.balanceChange >= 0 ? '+' : '−'}
                  {money(Math.abs(transaction.balanceChange))}
                </Text>
                {transaction.pointsChange !== 0 ? (
                  <Text style={styles.copy}>
                    {transaction.pointsChange > 0 ? '+' : ''}
                    {transaction.pointsChange} points
=======
          wallet.transactions.map((transaction, index) => (
            <ListItemEntrance key={transaction._id} index={index}>
              <View style={styles.transaction}>
                <View style={styles.transactionText}>
                  <Text style={styles.transactionTitle}>
                    {transaction.description}
>>>>>>> 85c1ddb (new_Changes)
                  </Text>
                  <Text style={styles.copy}>
                    {new Date(transaction.createdAt).toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={styles.transactionAmount}>
                  <Text style={styles.amount}>
                    {transaction.balanceChange >= 0 ? '+' : '−'}
                    {money(Math.abs(transaction.balanceChange))}
                  </Text>
                  {transaction.pointsChange !== 0 ? (
                    <Text style={styles.copy}>
                      {transaction.pointsChange > 0 ? '+' : ''}
                      {transaction.pointsChange} points
                    </Text>
                  ) : null}
                </View>
              </View>
            </ListItemEntrance>
          ))
        ) : (
          <Text style={styles.copy}>No wallet activity yet.</Text>
        )}
      </Card>
    </Page>
  );
};

const styles = StyleSheet.create({
  header: {gap: 5, marginBottom: 8},
  title: {fontSize: 24, fontWeight: '900', color: colors.ink},
  copy: {fontSize: 12, lineHeight: 18, color: colors.muted},
  balanceCard: {gap: 7, alignItems: 'flex-start', borderRadius: 12},
  balanceIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.paleBlue,
  },
  label: {fontSize: 12, fontWeight: '700', color: colors.muted},
  balance: {fontSize: 30, fontWeight: '900', color: colors.ink},
  card: {gap: 11, borderRadius: 12},
  cardTitle: {fontSize: 15, fontWeight: '800', color: colors.ink},
  points: {fontSize: 24, fontWeight: '900', color: colors.primaryDark},
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    color: colors.ink,
  },
  activityHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  refreshButton: {padding: 8},
  transaction: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 11,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  transactionText: {flex: 1, gap: 3},
  transactionTitle: {fontSize: 12, fontWeight: '700', color: colors.ink},
  transactionAmount: {alignItems: 'flex-end', gap: 3},
  amount: {fontSize: 12, fontWeight: '800', color: colors.ink},
});

export default CustomerWalletScreen;

import React from 'react';
import {StyleSheet, View} from 'react-native';
import {scale} from '../theme/scale';
import {colors} from '../theme/colors';

export const UI_Constants = {
  paddingH: scale(10),
  borderRadius: Math.min(scale(8), 8),
  HeaderIconSize: scale(26),
};
const styles = StyleSheet.create({
  flex: {flex: 1},
  borderBottom: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
const renderMarginVertical = (value: number) => {
  return <View style={{marginVertical: scale(value || 0)}} />;
};

const renderMarginBottom = (value: number) => {
  return <View style={{marginBottom: scale(value || 0)}} />;
};

const renderMarginTop = (value: number) => {
  return <View style={{marginTop: scale(value || 0)}} />;
};

const renderPaddingVertical = (value: number) => {
  return <View style={{paddingVertical: scale(value || 0)}} />;
};

const renderPaddingBottom = (value: number) => {
  return <View style={{paddingBottom: scale(value || 0)}} />;
};

const renderPaddingTop = (value: number) => {
  return <View style={{paddingTop: scale(value || 0)}} />;
};

const renderMarginHorizontal = (value: number) => {
  return <View style={{marginHorizontal: scale(value || 0)}} />;
};
const renderFlexView = () => {
  return <View style={styles.flex} />;
};

const renderBoderBottom = (value: number) => {
  return (
    <View
      style={[
        styles.borderBottom,
        {
          marginTop: scale(value),
          borderBottomColor: colors.btnBorder,
        },
      ]}
    />
  );
};

export {
  renderFlexView,
  renderMarginBottom,
  renderMarginHorizontal,
  renderMarginTop,
  renderMarginVertical,
  renderPaddingBottom,
  renderPaddingTop,
  renderPaddingVertical,
  renderBoderBottom,
};

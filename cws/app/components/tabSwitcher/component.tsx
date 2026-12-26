import React, {useState} from 'react';
import {FlatList, TouchableOpacity, Text, View} from 'react-native';
import {renderMarginBottom} from '../../utils/ui-utils';
import {ITabProps} from './ITab.props';
import {createStyles} from './tab.styles';
import {colors} from '../../theme/colors';

const TabSwitcher = ({
  title,
  data,
  onPress,
  tabStyle,
  tabContainerStyle,
  tabTextStyle,
}: ITabProps) => {
  const [active, setActive] = useState(data[0]);
  const styles = createStyles();
  return (
    <View style={styles.typeView}>
      {title && <Text style={styles.filterTypeText}>{title}</Text>}
      {renderMarginBottom(16)}
      <View style={[styles.tabContainer, tabContainerStyle]}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.contentContainerStyle}
          data={data}
          renderItem={({item}) => (
            <TouchableOpacity
              onPress={() => {
                onPress(item);
                setActive(item);
              }}
              style={[
                styles.tab,
                tabStyle,
                item.id === active.id && styles.activeTab,
              ]}>
              {item?.component && React.isValidElement(item?.component)
                ? React.cloneElement(item.component as React.ReactElement<any>, {
                    color: item?.id === active.id ? colors.white : colors.gray,
                  })
                : item?.component}
              <Text
                style={[
                  styles.tabText,
                  tabTextStyle,
                  item.id === active.id && styles.tabTextActive,
                ]}>
                {item.label}
              </Text>
            </TouchableOpacity>
          )}
        />
      </View>
    </View>
  );
};

export default TabSwitcher;

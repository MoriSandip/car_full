import React from 'react';
import {Image, TouchableOpacity, Text, View} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import Octicons from 'react-native-vector-icons/Octicons';
import assets from '../../assets';
import {goBack} from '../../navigators/navigation-utilities';
import {colors} from '../../theme/colors';
import {scale} from '../../theme/scale';
import {createStyles} from './header.styles';
import {IHeaderProps} from './IHeader.props';

const HeaderComponent = ({
  title,
  hasBack = false,
  actionComponent,
}: IHeaderProps) => {
  const styles = createStyles();
  const {logo_black, person} = assets;

  return (
    <View style={styles.header}>
      <View style={styles.flexRow}>
        {hasBack ? (
          <TouchableOpacity onPress={goBack} style={styles.borderRound}>
            <MaterialIcons
              name="chevron-left"
              size={scale(28)}
              color={colors.black}
            />
          </TouchableOpacity>
        ) : (
          <React.Fragment>
            <Image source={logo_black} style={styles.carLogo} />
            <Text style={styles.titleStyle}>{title}</Text>
          </React.Fragment>
        )}
        {actionComponent}
      </View>
      {title && <Text style={[styles.titleStyle, styles.t20]}>{title}</Text>}
      <View style={styles.flexRow}>
        {hasBack ? (
          <TouchableOpacity style={styles.borderRound}>
            <MaterialCommunityIcons
              name="dots-horizontal"
              size={scale(26)}
              color={colors.black}
            />
          </TouchableOpacity>
        ) : (
          <React.Fragment>
            <TouchableOpacity style={styles.borderRound}>
              <Octicons name="bell" size={scale(20)} color={colors.gray} />
            </TouchableOpacity>
            <TouchableOpacity>
              <Image source={person} style={styles.person} />
            </TouchableOpacity>
          </React.Fragment>
        )}
      </View>
    </View>
  );
};

export default HeaderComponent;

import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

type Props = {
  children: React.ReactNode;
};

type State = {
  hasError: boolean;
};

export default class MobileErrorBoundary extends React.Component<Props, State> {
  state: State = {hasError: false};

  static getDerivedStateFromError(): State {
    return {hasError: true};
  }

  private retry = () => {
    this.setState({hasError: false});
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container} accessibilityRole="alert">
          <Text style={styles.title}>This page couldn't be displayed</Text>
          <Text style={styles.message}>
            Something went wrong while loading this page. Please try again.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={this.retry}
            style={styles.button}>
            <Text style={styles.buttonText}>Try again</Text>
          </Pressable>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#F8FAFC',
  },
  title: {
    color: '#0F172A',
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  message: {
    marginTop: 12,
    color: '#475569',
    fontSize: 14,
    textAlign: 'center',
  },
  button: {
    marginTop: 24,
    borderRadius: 8,
    backgroundColor: '#0F172A',
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});

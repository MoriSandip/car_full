import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import MobileErrorBoundary from '../app/components/mobile/error-boundary';

const BrokenScreen = () => {
  throw new Error('Screen data is unavailable');
};

describe('MobileErrorBoundary', () => {
  it('shows a recovery screen when a page throws while rendering', () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

    try {
      ReactTestRenderer.act(() => {
        renderer = ReactTestRenderer.create(
          <MobileErrorBoundary>
            <BrokenScreen />
          </MobileErrorBoundary>,
        );
      });

      expect(
        renderer?.root.findByProps({children: "This page couldn't be displayed"}),
      ).toBeDefined();
      expect(
        renderer?.root.findByProps({accessibilityRole: 'button'}),
      ).toBeDefined();
    } finally {
      ReactTestRenderer.act(() => renderer?.unmount());
      consoleError.mockRestore();
    }
  });
});

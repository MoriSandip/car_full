import {JSX} from 'react';

export interface IBottomSheetProps {
  visible: boolean;
  setVisible: (e: any) => void;
  onClose?: () => void;
  children: JSX.Element;
}

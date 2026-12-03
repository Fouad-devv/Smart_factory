import { Toaster } from 'sonner';
import { useTheme } from '../../context/ThemeContext';

export function AppToaster() {
  const { theme } = useTheme();
  return (
    <Toaster
      theme={theme === 'system' ? 'system' : theme}
      richColors
      position="top-right"
      closeButton
    />
  );
}

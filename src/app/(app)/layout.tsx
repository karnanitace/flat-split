import MobileShellWrapper from '@/components/layout/MobileShellWrapper';
import { AuthProvider } from '@/contexts/AuthContext';

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>
      <MobileShellWrapper>{children}</MobileShellWrapper>
    </AuthProvider>
  );
}

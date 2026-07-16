import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import LoginPage from '@/app/(auth)/login/page';

// Mock next/navigation useRouter
const mockPush = vi.fn();
const mockRefresh = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter() {
    return {
      push: mockPush,
      refresh: mockRefresh,
    };
  },
}));

// Mock Supabase browser client
const mockSignInWithPassword = vi.fn();
vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient() {
    return {
      auth: {
        signInWithPassword: mockSignInWithPassword,
      },
    };
  },
}));

test('Login flow integration test: successfully signs in and redirects', async () => {
  mockSignInWithPassword.mockResolvedValueOnce({ data: { user: {} }, error: null });

  render(<LoginPage />);

  // Locate the input fields and button
  const emailInput = screen.getByLabelText(/email/i);
  const passwordInput = screen.getByLabelText(/password/i);
  const submitButton = screen.getByRole('button', { name: /sign in/i });

  // Fill in login credentials
  fireEvent.change(emailInput, { target: { value: 'user@example.com' } });
  fireEvent.change(passwordInput, { target: { value: 'password123' } });

  // Submit form
  fireEvent.click(submitButton);

  // Assert that Supabase auth was called and page redirected to dashboard
  await waitFor(() => {
    expect(mockSignInWithPassword).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'password123',
    });
    expect(mockPush).toHaveBeenCalledWith('/dashboard');
  });
});

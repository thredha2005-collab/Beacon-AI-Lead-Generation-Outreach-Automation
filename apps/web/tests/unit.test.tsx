import { render, screen } from '@testing-library/react';
import { PageHeader } from '@/components/shared/PageHeader';
import { expect, test } from 'vitest';

test('PageHeader renders title and description', () => {
  render(<PageHeader title="Test Title" description="Test Description" />);
  expect(screen.getByText('Test Title')).toBeInTheDocument();
  expect(screen.getByText('Test Description')).toBeInTheDocument();
});

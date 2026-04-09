import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type React from 'react';
import CoordinateInput from '@/components/CoordinateInput';

vi.mock('framer-motion', () => {
  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    motion: {
      div: ({ children, ...props }: React.ComponentProps<'div'>) => <div {...props}>{children}</div>,
    },
  };
});

describe('CoordinateInput', () => {
  it('resyncs displayed initial values when reopened', async () => {
    const onClose = vi.fn();
    const onSave = vi.fn();

    const { rerender } = render(
      <CoordinateInput
        open
        onClose={onClose}
        onSave={onSave}
        mode="wgs84"
        title="输入我方坐标"
        initialA={10}
        initialB={20}
      />
    );

    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('20')).toBeInTheDocument();

    rerender(
      <CoordinateInput
        open={false}
        onClose={onClose}
        onSave={onSave}
        mode="wgs84"
        title="输入我方坐标"
        initialA={10}
        initialB={20}
      />
    );

    rerender(
      <CoordinateInput
        open
        onClose={onClose}
        onSave={onSave}
        mode="wgs84"
        title="输入我方坐标"
        initialA={30}
        initialB={40}
      />
    );

    expect(screen.getByText('30')).toBeInTheDocument();
    expect(screen.getByText('40')).toBeInTheDocument();
  });

  it('submits valid coordinates', async () => {
    const onClose = vi.fn();
    const onSave = vi.fn();

    render(
      <CoordinateInput
        open
        onClose={onClose}
        onSave={onSave}
        mode="wgs84"
        title="输入我方坐标"
        initialA={31.2}
        initialB={121.4}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '确认' }));
    expect(onSave).toHaveBeenCalledWith({ a: 31.2, b: 121.4 });
    expect(onClose).toHaveBeenCalled();
  });
});

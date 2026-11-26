import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from './error-boundary'

// Mock the telemetry module
vi.mock('../../utils/telemetry/micro-sentry-telemetry', () => ({
  default: {
    captureError: vi.fn(),
  },
}))

// Mock the config module
vi.mock('../../config', () => ({
  default: {
    sourceCodeUrl: 'https://github.com/example/repo',
  },
}))

// Component that throws an error for testing
const ThrowError = ({ shouldThrow = false }: { shouldThrow?: boolean }) => {
  if (shouldThrow) {
    throw new Error('Test error message')
  }
  return <div>No error</div>
}

describe('ErrorBoundary', () => {
  it('should render children when no error occurs', () => {
    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={false} />
      </ErrorBoundary>,
    )

    expect(screen.getByText('No error')).toBeInTheDocument()
  })

  it('should render error UI when child component throws', () => {
    // Suppress console.error for this test
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>,
    )

    expect(screen.getByText('Что-то пошло не так')).toBeInTheDocument()
    expect(
      screen.getByText(/На сайте произошла ошибка/),
    ).toBeInTheDocument()

    // Should show error details
    expect(screen.getByText(/Test error message/)).toBeInTheDocument()

    // Should show action buttons
    expect(screen.getByRole('button', { name: /^Обновить$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Закрыть$/ })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /Скопировать сведения/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Сообщить о проблеме/ }),
    ).toBeInTheDocument()

    consoleSpy.mockRestore()
  })

  it('should expose stable error details and support link', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { container } = render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>,
    )

    const details = container.querySelector('pre')
    expect(details).toHaveTextContent('message: Test error message')
    expect(details).toHaveTextContent('stack: Error: Test error message')
    expect(details).toHaveTextContent('userAgent:')
    expect(screen.getByRole('link', { name: 'Сообщить о проблеме' })).toHaveAttribute('href', 'https://github.com/example/repo')

    consoleSpy.mockRestore()
  })

  it('should match snapshot for normal state', () => {
    const { container } = render(
      <ErrorBoundary>
        <div data-testid='child-content'>Test content</div>
      </ErrorBoundary>,
    )

    expect(container.firstChild).toMatchSnapshot()
  })
})

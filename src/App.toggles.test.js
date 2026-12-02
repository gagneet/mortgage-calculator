jest.mock('./config/features', () => ({
  featureToggles: {
    showOffsetAccount: false,
    showExtraRepayment: false,
    showUpfrontCosts: false,
    showMonteCarlo: false,
  },
}));

import { render, screen } from '@testing-library/react';
import App from './App';

describe('App — all feature toggles OFF', () => {
  beforeEach(() => render(<App />));

  test('offset balance input is not rendered', () => {
    expect(screen.queryByLabelText(/Offset balance/i)).not.toBeInTheDocument();
  });

  test('extra repayment input is not rendered', () => {
    expect(screen.queryByLabelText(/Extra repayment per period/i)).not.toBeInTheDocument();
  });

  test('stamp duty is hidden from the UI when upfront costs are disabled', () => {
    expect(screen.queryAllByText(/Estimated stamp duty/i)).toHaveLength(0);
  });

  test('the main workflow and primary actions still render', () => {
    expect(screen.getByText(/Australian Mortgage Calculator/i)).toBeInTheDocument();
    expect(screen.getByText(/Build your scenario/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Calculate repayments/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Clear form/i })).toBeInTheDocument();
  });

  test('the results still show core loan metrics without upfront costs', () => {
    expect(screen.getByText(/Loan amount to finance/i)).toBeInTheDocument();
    expect(screen.getByText(/Estimated LMI/i, { selector: 'dt' })).toBeInTheDocument();
    expect(screen.getByText(/Deposit committed/i, { selector: 'dt' })).toBeInTheDocument();
    expect(screen.getByText(/Repayment per Fortnight/i)).toBeInTheDocument();
    expect(screen.getByText(/Total interest/i, { selector: 'dt' })).toBeInTheDocument();
    expect(screen.getByText(/Total paid/i, { selector: 'dt' })).toBeInTheDocument();
  });
  test('shows the general-information disclaimer (T006)', () => {
    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent(/general information only/i);
    expect(footer).toHaveTextContent(/not financial advice/i);
    expect(footer).toHaveTextContent(/stamp duty and LMI are estimates/i);
  });
  test('the Monte Carlo panel is hidden when its toggle is off', () => {
    expect(screen.queryByRole('region', { name: /Investment property Monte Carlo/i })).not.toBeInTheDocument();
  });
});

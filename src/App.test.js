import { fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';

describe('App — redesigned mortgage workflow', () => {
  test('renders the workflow-driven layout and primary actions', () => {
    render(<App />);

    expect(screen.getByText(/Australian Mortgage Calculator/i)).toBeInTheDocument();
    expect(screen.getByText(/Build your scenario/i)).toBeInTheDocument();
    expect(screen.getByText(/Repayment summary/i)).toBeInTheDocument();
    expect(screen.getByText(/Balance over time/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Calculate repayments/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Clear form/i })).toBeInTheDocument();
  });

  test('shows the optional strategy inputs and upfront-cost information when toggles are on', () => {
    render(<App />);

    expect(screen.getByLabelText(/Offset balance \(AUD\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Extra repayment per period \(AUD\)/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Estimated stamp duty/i).length).toBeGreaterThan(0);
  });

  test('shows the derived loan snapshot from property value and deposit', () => {
    render(<App />);

    expect(screen.getByText(/Loan amount to finance/i)).toBeInTheDocument();
    expect(screen.getAllByText(/\$700,000\.00/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Deposit ratio: 20\.0%/i)).toBeInTheDocument();
  });

  test('state dropdown contains the supported states', () => {
    render(<App />);

    const stateSelect = screen.getByLabelText(/State \(stamp duty\)/i);
    const options = Array.from(stateSelect.options).map((option) => option.value);

    expect(options).toEqual(expect.arrayContaining(['NSW', 'VIC', 'QLD']));
  });

  test('changing the frequency requires calculate before the submitted result updates', () => {
    render(<App />);

    const frequencySelect = screen.getByLabelText(/Repayment frequency/i);
    fireEvent.change(frequencySelect, { target: { value: 'monthly' } });

    expect(screen.getByText(/Repayment per Fortnight/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Calculate repayments/i }));

    expect(screen.getByText(/Repayment per Month/i)).toBeInTheDocument();
  });

  test('invalid deposit shows inline validation and disables calculate', () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText(/Deposit \(AUD\)/i), { target: { value: '875000' } });

    expect(screen.getByText(/Deposit must be less than the property value/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Calculate repayments/i })).toBeDisabled();
  });

  test('clear form restores the default scenario', () => {
    render(<App />);

    const depositInput = screen.getByLabelText(/Deposit \(AUD\)/i);
    const checkbox = screen.getByRole('checkbox', { name: /Capitalise estimated LMI into loan/i });

    fireEvent.change(depositInput, { target: { value: '200000' } });
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: /Clear form/i }));

    expect(depositInput).toHaveValue(175000);
    expect(checkbox).toBeChecked();
    expect(screen.getByText(/Repayment per Fortnight/i)).toBeInTheDocument();
  });

  test('turning off LMI capitalisation and recalculating changes the financing summary label', () => {
    render(<App />);

    const checkbox = screen.getByRole('checkbox', { name: /Capitalise estimated LMI into loan/i });
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: /Calculate repayments/i }));

    expect(screen.getByText(/Financed loan without LMI/i)).toBeInTheDocument();
  });
  test('shows the general-information disclaimer (T006)', () => {
    render(<App />);
    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent(/general information only/i);
    expect(footer).toHaveTextContent(/not financial advice/i);
  });
  test('runs the investment property Monte Carlo seeded from the calculator', () => {
    render(<App />);
    const panel = screen.getByRole('region', { name: /Investment property Monte Carlo/i });
    expect(within(panel).getByLabelText(/Market/i)).toHaveValue('Sydney');

    fireEvent.change(within(panel).getByLabelText(/Simulations/i), { target: { value: '500' } });
    fireEvent.click(within(panel).getByRole('button', { name: /Run simulation/i }));

    expect(within(panel).getByText(/Median IRR/i)).toBeInTheDocument();
    expect(within(panel).getByText(/Chance of a real loss/i)).toBeInTheDocument();
    expect(within(panel).getByRole('table', { name: /Outcomes over 20 years \(500 simulations\)/i })).toBeInTheDocument();
  });
  test('recalculating the mortgage keeps Monte Carlo inputs but clears stale results', () => {
    render(<App />);
    const panel = screen.getByRole('region', { name: /Investment property Monte Carlo/i });
    fireEvent.change(within(panel).getByLabelText(/Starting weekly rent/i), { target: { value: '800' } });
    fireEvent.change(within(panel).getByLabelText(/Simulations/i), { target: { value: '500' } });
    fireEvent.click(within(panel).getByRole('button', { name: /Run simulation/i }));
    expect(within(panel).getByText(/Median IRR/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Deposit \(AUD\)/i), { target: { value: '300000' } });
    fireEvent.click(screen.getByRole('button', { name: /Calculate repayments/i }));

    expect(within(panel).queryByText(/Median IRR/i)).not.toBeInTheDocument();
    expect(within(panel).getByLabelText(/Starting weekly rent/i)).toHaveValue(800);
  });
});

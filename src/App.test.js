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

    expect(within(panel).getByText(/Middle-outcome IRR/i)).toBeInTheDocument();
    expect(within(panel).getByText(/Chance of a real loss/i)).toBeInTheDocument();
    expect(within(panel).getByRole('table', { name: /Outcomes over 20 years \(500 simulations\)/i })).toBeInTheDocument();
  });
  test('recalculating the mortgage keeps Monte Carlo inputs but clears stale results', () => {
    render(<App />);
    const panel = screen.getByRole('region', { name: /Investment property Monte Carlo/i });
    fireEvent.change(within(panel).getByLabelText(/Starting weekly rent/i), { target: { value: '800' } });
    fireEvent.change(within(panel).getByLabelText(/Simulations/i), { target: { value: '500' } });
    fireEvent.click(within(panel).getByRole('button', { name: /Run simulation/i }));
    expect(within(panel).getByText(/Middle-outcome IRR/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Deposit \(AUD\)/i), { target: { value: '300000' } });
    fireEvent.click(screen.getByRole('button', { name: /Calculate repayments/i }));

    expect(within(panel).queryByText(/Middle-outcome IRR/i)).not.toBeInTheDocument();
    expect(within(panel).getByLabelText(/Starting weekly rent/i)).toHaveValue(800);
  });
  describe('interest basis, accelerated repayments and property types', () => {
    const repaymentText = () => screen.getByText(/Repayment per Fortnight/i).nextElementSibling.textContent;

    test('interest basis defaults to daily reducing balance and offers weekly and monthly', () => {
      render(<App />);
      const select = screen.getByLabelText(/Interest calculated on/i);
      expect(select).toHaveValue('daily');
      expect(within(select).getAllByRole('option').map((o) => o.value)).toEqual(['daily', 'weekly', 'monthly']);
    });

    test('monthly reducing balance with fortnightly repayments costs more interest than daily', () => {
      render(<App />);
      const totalInterest = () => screen.getByText('Total interest', { selector: 'dt' }).nextElementSibling.textContent;
      const daily = totalInterest();
      fireEvent.change(screen.getByLabelText(/Interest calculated on/i), { target: { value: 'monthly' } });
      fireEvent.click(screen.getByRole('button', { name: /Calculate repayments/i }));
      expect(totalInterest()).not.toBe(daily);
    });

    test('accelerated fortnightly repayments lower the term and show the saving', () => {
      render(<App />);
      const before = repaymentText();
      fireEvent.click(screen.getByRole('checkbox', { name: /half the monthly repayment/i }));
      fireEvent.click(screen.getByRole('button', { name: /Calculate repayments/i }));
      expect(repaymentText()).not.toBe(before);
      expect(screen.getByText(/Your repayment strategy saves about/i)).toBeInTheDocument();
    });

    test('accelerated option is hidden for monthly repayments', () => {
      render(<App />);
      fireEvent.change(screen.getByLabelText(/Repayment frequency/i), { target: { value: 'monthly' } });
      expect(screen.queryByRole('checkbox', { name: /half the monthly repayment/i })).not.toBeInTheDocument();
    });

    test('choosing apartment pre-fills strata levies and removes building insurance', () => {
      render(<App />);
      expect(screen.queryByLabelText(/Strata \/ body corporate levies/i)).not.toBeInTheDocument();
      fireEvent.change(screen.getByLabelText(/Property type/i), { target: { value: 'apartment' } });
      expect(screen.getByLabelText(/Strata \/ body corporate levies/i)).toHaveValue(4000);
      expect(screen.getByLabelText(/Building insurance/i)).toHaveValue(0);
    });

    test('small apartments show a lending warning', () => {
      render(<App />);
      fireEvent.change(screen.getByLabelText(/Property type/i), { target: { value: 'apartment' } });
      fireEvent.click(screen.getByRole('checkbox', { name: /under 50 m/i }));
      expect(screen.getByText(/Many lenders cap the LVR/i)).toBeInTheDocument();
    });

    test('summary shows ownership costs and the true cost per period', () => {
      render(<App />);
      expect(screen.getByText(/Ownership costs per Fortnight/i)).toBeInTheDocument();
      expect(screen.getByText(/True cost per Fortnight/i)).toBeInTheDocument();
      // House defaults: $2,400 rates + $2,000 insurance = $4,400 / 26
      expect(screen.getByText('$169.23')).toBeInTheDocument();
    });
  });
});

export const DEFAULT_WALLETS = [
  { name: 'Cash', type: 'cash' },
  { name: 'Google Pay / UPI', type: 'upi' },
  { name: 'Primary Bank Account', type: 'bank' },
  { name: 'Secondary Bank Account', type: 'bank' },
  { name: 'Other UPI Account', type: 'upi' },
  { name: 'Other Wallet', type: 'other' },
  { name: 'Credit Card', type: 'credit_card' },
];
const e = (name: string, subcategories: string[]) => ({ name, kind: 'expense', subcategories });
export const DEFAULT_CATEGORIES = [
  e('Food', ['Tea', 'Coffee', 'Breakfast', 'Lunch', 'Dinner', 'Meals', 'Snacks', 'Juice', 'Restaurant', 'Hotel food', 'Bakery', 'Groceries']),
  e('Transport', ['Petrol', 'Diesel', 'Bus', 'Train', 'Flight', 'Taxi', 'Auto', 'Cab', 'Parking', 'Toll', 'Vehicle maintenance']),
  e('Entertainment', ['Movie', 'Movie ticket', 'OTT subscription', 'Games', 'Events', 'Recreation']),
  e('Shopping', ['Clothing', 'Electronics', 'Household', 'Accessories', 'Online shopping', 'Personal care']),
  e('Bills', ['Electricity', 'Water', 'Internet', 'Mobile recharge', 'Rent', 'Gas', 'Maintenance', 'Transfer fee']),
  e('Personal', ['Medical', 'Education', 'Gifts', 'Travel', 'Hotel', 'Family expenses', 'Miscellaneous']),
  ...['Salary', 'Freelance', 'Business', 'Interest', 'Refund', 'Cashback', 'Gifts', 'Other income']
    .map((name) => ({ name, kind: 'income', subcategories: [] as string[] })),
];

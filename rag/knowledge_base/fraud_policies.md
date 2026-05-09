# AEGIS AI Fraud Policy: Mule Account Detection

## Definition
A Mule Account is a bank account used by criminals to launder money. The account holder (the "mule") is often recruited to receive money from a victim's account and then transfer it to another account, typically for a small commission.

## Key Indicators
1. **Balance Drain Scheme**: The sender's balance is suddenly reduced to zero or near zero in a single transaction or multiple rapid transactions.
2. **Receiver Inconsistency**: The receiver's balance does not increase by the amount sent, or the funds are immediately moved out to another untraceable source.
3. **High-Risk Types**: `TRANSFER` and `CASH_OUT` are the primary types used in mule operations.
4. **New Accounts**: Accounts with very few historical transactions suddenly receiving large sums.

## Action Protocol
If a transaction matches the "Mule Transfer" pattern (Sender Zeroed Out + High Amount + High-Risk Type):
1. **Immediate Action**: Freeze the funds in the receiver's account if possible.
2. **Investigation**: Verify the identity of both parties and check for links to known fraud networks.
3. **Reporting**: File a Suspicious Activity Report (SAR) with the financial regulatory authority.

---

# AEGIS AI Fraud Policy: Identity Theft & Account Takeover

## Definition
Account Takeover (ATO) occurs when a fraudster gains unauthorized access to a victim's account and performs unauthorized transactions.

## Key Indicators
1. **Late-Night Activity**: Transactions occurring between 22:00 and 05:00 for users who typically transact during business hours.
2. **Geographic Anomalies**: (Not currently tracked in this model, but part of general policy).
3. **Round Amounts**: Fraudsters often test accounts with round numbers (e.g., $1000, $5000) before draining them.
4. **Deviation Ratio**: Transactions that are 3x or higher than the account's average historical transaction amount.

## Action Protocol
1. **Verification**: Contact the account holder via a secondary channel (MFA) to confirm the transaction.
2. **Limitation**: Temporarily lower the transaction limit for the account until identity is re-verified.

# Muku Contract

Blockchain-based smart contract project for managing Muku music challenge voting results.

**Currently Active Contract**: MukuChallengeResult.sol

## Installation

```bash
# Install dependencies
npm install --legacy-peer-deps
```

## Development Commands

### Compilation
```bash
# Compile smart contracts
npm run compile

# Clean build artifacts
npm run clean
```

### Testing
```bash
# Run all tests
npm test

# Run specific test
npx hardhat test test/MukuChallengeResult.test.ts

# Check test coverage
npm run test:coverage
```

### Deployment
```bash
# Deploy to Monad Testnet
npm run deploy:muku:monad      # Deploy MukuChallengeResult

# Upgrade contract
npm run upgrade:monad

# Verify contract
npm run verify:monad
```

## Project Structure

```
muku-contract/
├── contracts/
│   ├── MukuChallengeResult.sol           # Merkle Root-based challenge voting contract
│   └── archived/
│       └── VotingRecord.sol              # (Unused) Full voting management contract
├── scripts/
│   ├── deploy-muku-challenge-result.ts   # MukuChallengeResult deployment script
│   ├── upgrade.ts                        # Upgrade script
│   └── verify.ts                         # Verification script
├── test/
│   └── MukuChallengeResult.test.ts      # MukuChallengeResult tests
└── hardhat.config.ts                     # Hardhat configuration
```

## Environment Configuration

Create a `.env` file with the following content:

```bash
# See .env.example for reference
MONAD_TESTNET_RPC_URL=<Your Monad testnet RPC URL>
PRIVATE_KEY=<Your deployment wallet private key>
MONAD_SCAN_API_KEY=<Your Monad scan API key>
```

## Contract Overview

### MukuChallengeResult
- Merkle Root-based challenge voting result storage
- No time constraints
- Independent management per challenge (ID, title, composer, winner)
- Singer voting results verified via Merkle Proof
- Result update and finalization functionality
- Gas-efficient design
- UUPS upgradeable pattern

## Quick Start

```bash
# 1. Clone the project
git clone <repository-url>
cd muku-contract

# 2. Install dependencies
npm install --legacy-peer-deps

# 3. Configure environment variables
cp .env.example .env
# Edit .env file

# 4. Compile
npm run compile

# 5. Run tests
npm test

# 6. Deploy (Monad Testnet)
npm run deploy:muku:monad
```

## Test Results

### MukuChallengeResult
- 54 tests passing
- Includes: deployment, challenge result recording, result updates, challenge finalization, Merkle proof verification, composer queries, multiple challenge management, and upgradeability tests

## Key Features

### Challenge Result Recording
- Records challenge ID, title, composer ID, winner singer ID, and Merkle Root in a single transaction
- Uses external challenge ID from Muku service (not auto-incremented)

### Result Update
- Challenges can be updated before finalization
- Winner and Merkle Root can be changed

### Challenge Finalization
- Permanently locks the results
- No updates allowed after finalization

### Merkle Proof Verification
- Verifies voting results via Merkle Proof
- Gas-efficient off-chain data verification

## Additional Documentation

- [Hardhat Documentation](https://hardhat.org/docs)
- [OpenZeppelin Upgrades](https://docs.openzeppelin.com/upgrades-plugins/1.x/)

## License

MIT

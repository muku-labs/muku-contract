import {HardhatUserConfig} from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import "@openzeppelin/hardhat-upgrades";
import "@nomicfoundation/hardhat-verify";
import * as dotenv from "dotenv";

dotenv.config();

const config: HardhatUserConfig = {
    solidity: {
        version: "0.8.22",
        settings: {
            optimizer: {
                enabled: true,
                runs: 200
            }
        }
    },
    networks: {
        hardhat: {
            chainId: 1337
        },
        monadTestnet: {
            url: process.env.MONAD_TESTNET_RPC_URL || "",
            chainId: 10143,
            accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : []
        }
    },
    sourcify: {
        enabled: true,
        apiUrl: "https://sourcify-api-monad.blockvision.org",
        browserUrl: "https://testnet.monadexplorer.com"
    },
    etherscan: {
        enabled: false,
        apiKey: {
            monadTestnet: process.env.MONAD_SCAN_API_KEY || ""
        },
        customChains: [
            {
                network: "monadTestnet",
                chainId: 41454,
                urls: {
                    apiURL: "https://api-testnet.monad.xyz/api",
                    browserURL: "https://testnet.monad.xyz"
                }
            }
        ]
    }
};

export default config;

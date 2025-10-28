// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

/// @title MukuChallengeResult - Muku Challenge result management contract
/// @notice Manages challenge results where composers create challenges and singers compete
contract MukuChallengeResult is Initializable, UUPSUpgradeable, OwnableUpgradeable {
    struct Challenge {
        uint256 composerId;     // Muku service composer ID (off-chain)
        uint256 winnerSingerId; // Winner singer ID after voting (0 if not decided)
        bytes32 merkleRoot;     // Voting result Merkle Root
        bool isFinalized;       // Whether the result is finalized
        string title;           // Challenge song title
    }

    /// @dev Challenge ID => Challenge info
    mapping(uint256 => Challenge) public challenges;
    uint256 public challengeCount; // Total number of challenges

    /// @dev Storage gap for future upgrades
    uint256[48] private __gap;

    event ChallengeCreated(
        uint256 indexed challengeId,
        string title,
        uint256 indexed composerId
    );
    event ResultRecorded(
        uint256 indexed challengeId,
        uint256 indexed winnerSingerId,
        bytes32 merkleRoot
    );
    event ChallengeFinalized(uint256 indexed challengeId);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /// @notice Initialize the contract (called during proxy deployment)
    function initialize(address initialOwner) public initializer {
        __Ownable_init(initialOwner);
        __UUPSUpgradeable_init();
    }

    /// @dev Authorize upgrade check
    function _authorizeUpgrade(address newImplementation)
        internal
        override
        onlyOwner
    {}

    /// @notice Record challenge result in a single transaction
    /// @param challengeId Unique identifier for the challenge (from Muku service)
    /// @param title Title of the challenge song
    /// @param composerId Muku service composer ID
    /// @param winnerSingerId ID of the winning singer
    /// @param merkleRoot Merkle Root of voting results for verification
    function recordChallengeResult(
        uint256 challengeId,
        string calldata title,
        uint256 composerId,
        uint256 winnerSingerId,
        bytes32 merkleRoot
    ) external onlyOwner {
        require(bytes(challenges[challengeId].title).length == 0, "Challenge already exists");
        require(composerId > 0, "Invalid composer ID");
        require(winnerSingerId > 0, "Invalid winner ID");
        require(merkleRoot != bytes32(0), "Invalid merkle root");

        challenges[challengeId] = Challenge({
            title: title,
            composerId: composerId,
            winnerSingerId: winnerSingerId,
            merkleRoot: merkleRoot,
            isFinalized: false
        });

        if (challengeId > challengeCount) {
            challengeCount = challengeId;
        }

        emit ChallengeCreated(challengeId, title, composerId);
        emit ResultRecorded(challengeId, winnerSingerId, merkleRoot);
    }

    /// @notice Finalize the challenge result (cannot be changed after)
    /// @param challengeId ID of the challenge
    function finalizeChallenge(uint256 challengeId) external onlyOwner {
        Challenge storage challenge = challenges[challengeId];
        require(bytes(challenge.title).length > 0, "Challenge does not exist");
        require(!challenge.isFinalized, "Already finalized");

        challenge.isFinalized = true;
        emit ChallengeFinalized(challengeId);
    }

    /// @notice Verify voting proof for a specific challenge
    /// @param challengeId Challenge ID
    /// @param proof Merkle Proof path
    /// @param leaf Leaf in keccak256(abi.encode(...)) format
    function verifyVotingProof(
        uint256 challengeId,
        bytes32[] calldata proof,
        bytes32 leaf
    ) external view returns (bool) {
        require(challenges[challengeId].merkleRoot != bytes32(0), "Merkle root not set");
        return MerkleProof.verify(proof, challenges[challengeId].merkleRoot, leaf);
    }

    /// @notice Get challenge information
    /// @param challengeId ID of the challenge
    /// @return title Song title
    /// @return composerId Composer ID
    /// @return winnerSingerId Winner singer ID
    /// @return merkleRoot Voting result Merkle Root
    /// @return isFinalized Challenge finalized status
    function getChallenge(uint256 challengeId) external view returns (
        string memory title,
        uint256 composerId,
        uint256 winnerSingerId,
        bytes32 merkleRoot,
        bool isFinalized
    ) {
        Challenge memory challenge = challenges[challengeId];
        return (
            challenge.title,
            challenge.composerId,
            challenge.winnerSingerId,
            challenge.merkleRoot,
            challenge.isFinalized
        );
    }

    /// @notice Get challenge winner
    /// @param challengeId ID of the challenge
    /// @return Winner singer ID (0 if not decided)
    function getChallengeWinner(uint256 challengeId) external view returns (uint256) {
        return challenges[challengeId].winnerSingerId;
    }

    /// @notice Check if a challenge is finalized
    /// @param challengeId ID of the challenge
    /// @return true if the challenge is finalized
    function isChallengeFinalized(uint256 challengeId) external view returns (bool) {
        return challenges[challengeId].isFinalized;
    }

    /// @notice Update challenge result (only if not finalized)
    /// @param challengeId ID of the challenge to update
    /// @param winnerSingerId New winner singer ID
    /// @param merkleRoot New Merkle Root
    function updateChallengeResult(
        uint256 challengeId,
        uint256 winnerSingerId,
        bytes32 merkleRoot
    ) external onlyOwner {
        Challenge storage challenge = challenges[challengeId];
        require(bytes(challenge.title).length > 0, "Challenge does not exist");
        require(!challenge.isFinalized, "Challenge already finalized");
        require(winnerSingerId > 0, "Invalid winner ID");
        require(merkleRoot != bytes32(0), "Invalid merkle root");

        challenge.winnerSingerId = winnerSingerId;
        challenge.merkleRoot = merkleRoot;

        emit ResultRecorded(challengeId, winnerSingerId, merkleRoot);
    }

    /// @notice Get challenges by composer (WARNING: Gas intensive for large challengeCount)
    /// @dev Recommended to use ChallengeCreated event filtering instead for better performance
    /// @param composerId Composer ID to search
    /// @return Array of challenge IDs created by the composer
    /// @custom:gas-warning This function loops through all challenge IDs up to challengeCount.
    ///                     For production use, query ChallengeCreated events off-chain instead.
    function getChallengesByComposer(uint256 composerId) external view returns (uint256[] memory) {
        uint256 count = 0;

        // First pass: count challenges for this composer
        // NOTE: challengeCount tracks the highest ID, not the total count
        // Some IDs may be empty if challenges were created with non-sequential IDs
        for (uint256 i = 1; i <= challengeCount; i++) {
            if (bytes(challenges[i].title).length > 0 && challenges[i].composerId == composerId) {
                count++;
            }
        }

        // Second pass: populate array
        uint256[] memory composerChallenges = new uint256[](count);
        uint256 index = 0;

        for (uint256 i = 1; i <= challengeCount; i++) {
            if (bytes(challenges[i].title).length > 0 && challenges[i].composerId == composerId) {
                composerChallenges[index] = i;
                index++;
            }
        }

        return composerChallenges;
    }
}

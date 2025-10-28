// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";

contract VotingRecord is Initializable, UUPSUpgradeable, OwnableUpgradeable {
    struct VoteResult {
        string proposalId;
        string proposalTitle;
        uint256 totalVotes;
        uint256 yesVotes;
        uint256 noVotes;
        uint256 abstainVotes;
        uint256 startTime;
        uint256 endTime;
        bool finalized;
        string metadata;
    }

    struct VoterInfo {
        bool hasVoted;
        uint8 voteChoice; // 0: No, 1: Yes, 2: Abstain
        uint256 votedAt;
    }

    mapping(uint256 => VoteResult) public voteResults;
    mapping(uint256 => mapping(address => VoterInfo)) public voterRecords;
    mapping(string => uint256) public proposalIdToIndex;

    uint256 public totalProposals;

    event VoteRecorded(
        uint256 indexed proposalIndex,
        string proposalId,
        address indexed voter,
        uint8 voteChoice,
        uint256 timestamp
    );

    event VoteFinalized(
        uint256 indexed proposalIndex,
        string proposalId,
        uint256 totalVotes,
        uint256 yesVotes,
        uint256 noVotes,
        uint256 abstainVotes
    );

    event ProposalCreated(
        uint256 indexed proposalIndex,
        string proposalId,
        string proposalTitle,
        uint256 startTime,
        uint256 endTime
    );

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address _owner) public initializer {
        __Ownable_init(_owner);
        __UUPSUpgradeable_init();
    }

    function createProposal(
        string memory _proposalId,
        string memory _proposalTitle,
        uint256 _startTime,
        uint256 _endTime,
        string memory _metadata
    ) external onlyOwner {
        require(bytes(_proposalId).length > 0, "Proposal ID cannot be empty");
        require(proposalIdToIndex[_proposalId] == 0, "Proposal ID already exists");
        require(_endTime > _startTime, "End time must be after start time");

        totalProposals++;
        uint256 proposalIndex = totalProposals;

        voteResults[proposalIndex] = VoteResult({
            proposalId: _proposalId,
            proposalTitle: _proposalTitle,
            totalVotes: 0,
            yesVotes: 0,
            noVotes: 0,
            abstainVotes: 0,
            startTime: _startTime,
            endTime: _endTime,
            finalized: false,
            metadata: _metadata
        });

        proposalIdToIndex[_proposalId] = proposalIndex;

        emit ProposalCreated(proposalIndex, _proposalId, _proposalTitle, _startTime, _endTime);
    }

    function recordVote(
        string memory _proposalId,
        address _voter,
        uint8 _voteChoice
    ) external onlyOwner {
        uint256 proposalIndex = proposalIdToIndex[_proposalId];
        require(proposalIndex > 0, "Proposal does not exist");

        VoteResult storage result = voteResults[proposalIndex];
        require(!result.finalized, "Voting has been finalized");
        require(block.timestamp >= result.startTime, "Voting has not started");
        require(block.timestamp <= result.endTime, "Voting has ended");

        VoterInfo storage voter = voterRecords[proposalIndex][_voter];
        require(!voter.hasVoted, "Voter has already voted");
        require(_voteChoice <= 2, "Invalid vote choice");

        voter.hasVoted = true;
        voter.voteChoice = _voteChoice;
        voter.votedAt = block.timestamp;

        result.totalVotes++;

        if (_voteChoice == 0) {
            result.noVotes++;
        } else if (_voteChoice == 1) {
            result.yesVotes++;
        } else {
            result.abstainVotes++;
        }

        emit VoteRecorded(proposalIndex, _proposalId, _voter, _voteChoice, block.timestamp);
    }

    function recordBatchVotes(
        string memory _proposalId,
        address[] memory _voters,
        uint8[] memory _voteChoices
    ) external onlyOwner {
        require(_voters.length == _voteChoices.length, "Arrays length mismatch");

        uint256 proposalIndex = proposalIdToIndex[_proposalId];
        require(proposalIndex > 0, "Proposal does not exist");

        VoteResult storage result = voteResults[proposalIndex];
        require(!result.finalized, "Voting has been finalized");
        require(block.timestamp >= result.startTime, "Voting has not started");
        require(block.timestamp <= result.endTime, "Voting has ended");

        for (uint256 i = 0; i < _voters.length; i++) {
            VoterInfo storage voter = voterRecords[proposalIndex][_voters[i]];
            require(!voter.hasVoted, "Voter has already voted");
            require(_voteChoices[i] <= 2, "Invalid vote choice");

            voter.hasVoted = true;
            voter.voteChoice = _voteChoices[i];
            voter.votedAt = block.timestamp;

            result.totalVotes++;

            if (_voteChoices[i] == 0) {
                result.noVotes++;
            } else if (_voteChoices[i] == 1) {
                result.yesVotes++;
            } else {
                result.abstainVotes++;
            }

            emit VoteRecorded(proposalIndex, _proposalId, _voters[i], _voteChoices[i], block.timestamp);
        }
    }

    function finalizeVoting(string memory _proposalId) external onlyOwner {
        uint256 proposalIndex = proposalIdToIndex[_proposalId];
        require(proposalIndex > 0, "Proposal does not exist");

        VoteResult storage result = voteResults[proposalIndex];
        require(!result.finalized, "Already finalized");
        require(block.timestamp > result.endTime, "Voting period not ended");

        result.finalized = true;

        emit VoteFinalized(
            proposalIndex,
            _proposalId,
            result.totalVotes,
            result.yesVotes,
            result.noVotes,
            result.abstainVotes
        );
    }

    function updateMetadata(
        string memory _proposalId,
        string memory _newMetadata
    ) external onlyOwner {
        uint256 proposalIndex = proposalIdToIndex[_proposalId];
        require(proposalIndex > 0, "Proposal does not exist");

        voteResults[proposalIndex].metadata = _newMetadata;
    }

    function getVoteResult(string memory _proposalId)
        external
        view
        returns (VoteResult memory)
    {
        uint256 proposalIndex = proposalIdToIndex[_proposalId];
        require(proposalIndex > 0, "Proposal does not exist");
        return voteResults[proposalIndex];
    }

    function getVoterInfo(string memory _proposalId, address _voter)
        external
        view
        returns (VoterInfo memory)
    {
        uint256 proposalIndex = proposalIdToIndex[_proposalId];
        require(proposalIndex > 0, "Proposal does not exist");
        return voterRecords[proposalIndex][_voter];
    }

    function hasVoted(string memory _proposalId, address _voter)
        external
        view
        returns (bool)
    {
        uint256 proposalIndex = proposalIdToIndex[_proposalId];
        if (proposalIndex == 0) return false;
        return voterRecords[proposalIndex][_voter].hasVoted;
    }

    function _authorizeUpgrade(address newImplementation)
        internal
        override
        onlyOwner
    {}
}

# Agentic flow: delegated requests

The agent acts with the verified principal's permissions and nothing more.

```mermaid
stateDiagram-v2
  [*] --> Received
  Received --> ModelProposal : message sent to OfflineModel.choose_tool
  ModelProposal --> NoAction : no tool matched
  ModelProposal --> Refused : tool not in registry
  ModelProposal --> Refused : write tool proposed by model
  ModelProposal --> PermissionCheck : read tool proposed
  PermissionCheck --> Refused : principal lacks the tool permission
  PermissionCheck --> Executed : permission present
  Executed --> Filtered : results limited to clearance
  Filtered --> [*]
  NoAction --> [*]
  Refused --> [*]
```

Writes such as `keys.rotate` only run from `POST /v1/keys/rotate`, never from model output.

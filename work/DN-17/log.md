### 2026-12-12T12:45:58Z
Created.

### 2026-12-12T12:51:24Z
Create the Turnstile widget via the Cloudflare API (owner logged in to Cloudflare).

### 2026-12-23T17:31:12Z
From DN-15's review: auth goes on implement(contract).use(auth), before the input check; every contract declares .output(); the RPC handler passes no context yet (RpcRouter's type says so), so ownerProcedure's headers and publicProcedure's requestIp must be added to createRpcHandler.

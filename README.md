# QuickOps – Ops Queue

QuickOps is a local request triage application built with Next.js, TypeScript and SQLite. It helps coordinators manage incoming requests, check agent capacity and assign work based on priority, required skills and available capacity.

![Queue after assignment](docs/queue.png)

## Getting started

Make sure you have Node.js 22.16 or newer and npm installed.

From the project directory, run:

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

The database is created automatically at `data/quickops.sqlite` on the first visit or API request. It uses the three agents and nine requests provided in `lib/seed.json` as its initial data.

Changes are saved in SQLite and retained when the application restarts. To use a different database file, set the `QUICKOPS_DB` environment variable.

## Features

- Create requests with a priority, required skill and effort estimate.
- View and filter the request queue.
- Check agent skills and remaining capacity.
- Automatically assign pending requests to suitable agents.
- View reasons why requests could not be assigned.
- Retain requests and assignments across application restarts.

## API endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/agents` | Returns agents, their skills and total capacities. |
| GET | `/api/requests` | Returns requests in processing order, including assignment details and reasons. |
| POST | `/api/requests` | Creates a pending request and returns the saved record with HTTP 201. |
| POST | `/api/assignment` | Runs the assignment process and returns the newly assigned count, unassigned requests with reasons, and updated agents and requests. |

### Creating a request

```bash
curl -X POST http://localhost:3000/api/requests \
  -H 'Content-Type: application/json' \
  -d '{"title":"Triage export failure","priority":1,"skill":"data","effortPoints":2}'
```

The title must contain 3–120 characters after trimming. Priority must be 1, 2 or 3, skill must be `api`, `ui`, `data` or `security`, and effort points must be an integer between 1 and 5.

Request IDs and UTC timestamps are generated on the server. Invalid input returns HTTP 400, while unsupported methods return HTTP 405 with an `Allow` header.

### Running an assignment

```bash
curl -X POST http://localhost:3000/api/assignment
```

## How the assignment works

Requests are processed in priority order, with priority 1 handled first. If two requests have the same priority, the older request is processed first. Request IDs are used as the final tie-breaker.

For each request, the application looks for agents who have the required skill and enough remaining capacity. It selects the agent with the most available capacity. If multiple agents have the same remaining capacity, the agent whose ID comes first lexicographically is selected.

Once a request is assigned, the agent's remaining capacity is reduced before the next request is processed. If no suitable agent is available, the request stays unassigned and the reason is recorded.

Existing assignments are preserved on subsequent runs, while previously unassigned requests are reconsidered.

## Design decisions

I used SQLite because the application is designed to run locally. It provides persistent storage without requiring a separate database server.

Agents and requests are stored in separate tables. Agent skills are stored as a JSON list, and each assigned request references its agent. Remaining capacity is calculated from existing assignments rather than stored separately, which avoids having to maintain two sources of truth.

New requests start with a null assignment and reason. The interface displays them as “Awaiting run”.

The assignment process runs inside an immediate SQLite transaction. This prevents concurrent write operations from changing the queue while an assignment run is in progress and helps avoid assigning more work than an agent can handle.

## Seed data results

With the supplied seed data, the first assignment run assigns six of the nine requests. The remaining three are:

| Request | Reason |
| --- | --- |
| R105 | No agent has the required security skill. |
| R106 | Matching agents have insufficient remaining capacity. |
| R108 | Matching agents have insufficient remaining capacity. |

A second run assigns zero additional requests and preserves the existing assignments.

## Testing

Run the automated tests with:

```bash
npm test
```

The tests cover the assignment logic and request validation rules.

To build and run the production version:

```bash
npm run build
npm start
```

## What I would improve next

With more time, I would add an integration test using two concurrent clients and a temporary SQLite database to verify how overlapping request creation and assignment operations behave under write contention.

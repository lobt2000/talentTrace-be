# TalentTrace API

REST API for TalentTrace, a small hiring and staff-performance app. The web
client lives in [talentTrace-fe](https://github.com/lobt2000/talentTrace-fe).

Built with Express 5, MongoDB (Mongoose 9) and JWT authentication.

## Getting started

You need Node.js 22.13 or newer and a MongoDB database.

```sh
npm install
cp config.env.example config.env   # then fill in JWT_SECRET and DATABASE
npm run dev
```

The API listens on `http://127.0.0.1:3000/api/v1`. `GET /health` answers without
signing in.

| Script                    | What it does                              |
| ------------------------- | ----------------------------------------- |
| `npm run dev`             | Starts the server and restarts on changes |
| `npm start`               | Starts the server                         |
| `npm test`                | Runs the API tests on a throwaway MongoDB |
| `npm run lint`            | Checks the code with ESLint               |
| `npm run format`          | Formats the code with Prettier            |
| `npm run migrate:tenancy` | Prepares a pre-2.0 database (see below)   |

The first test run downloads a MongoDB binary.

## Accounts and access

- A **company** signs up with an email and password. It manages managers,
  employees and join requests.
- A **manager** belongs to one company. A company creates managers and sends each
  an invite link, or a manager signs up and waits for the company to accept.
- Data is private to a company. Records of another company answer `404`.

| Action                             | Company | Manager                 |
| ---------------------------------- | ------- | ----------------------- |
| Read managers and employees        | yes     | yes                     |
| Create, edit, delete them          | yes     | no                      |
| Change an employee's managers team | yes     | if they are the HR      |
| Write performance reviews          | yes     | yes                     |
| Create vacancies                   | yes     | yes                     |
| Edit or delete a vacancy           | yes     | if on its hiring team   |
| Create and edit candidates         | yes     | yes                     |
| Change interview stages            | no      | for their own vacancies |

## Endpoints

All paths start with `/api/v1`. Send the token as `Authorization: Bearer <token>`.
Successful responses look like `{ "status": "success", "data": ... }`, errors like
`{ "status": "fail", "message": "..." }`.

| Path                               | Methods               |
| ---------------------------------- | --------------------- |
| `/signUpCompany`, `/signUpManager` | POST, no token        |
| `/loginByCompany`, `/loginByUser`  | POST, no token        |
| `/updateManagerPassword`           | PATCH, no token       |
| `/users`                           | GET                   |
| `/managers`, `/managers/:id`       | GET POST PATCH DELETE |
| `/managers/:id/invite`             | POST                  |
| `/company/notiffications`          | GET POST              |
| `/employees`, `/employees/:id`     | GET POST PATCH DELETE |
| `/employees/:id/perfomances[/:id]` | GET POST PATCH DELETE |
| `/perfomances/:id`                 | GET PATCH             |
| `/perfomances/files?id=`           | GET POST PATCH        |
| `/vacancies`, `/vacancies/:id`     | GET POST PATCH DELETE |
| `/vacancies/:id/hiring_team`       | GET PATCH             |
| `/vacancies/:id/candidates`        | GET                   |
| `/candidates`, `/candidates/:id`   | GET POST PATCH DELETE |
| `/options/score`, `/options/stage` | GET POST DELETE       |

Files are stored in MongoDB as base64 text, so an upload can be 15 MB at most.

## Upgrading a database from before 2.0

Vacancies and candidates did not record which company owns them, so 2.0 hides
them until they have an owner. Back up the database, then run:

```sh
npm run migrate:tenancy              # shows what would change
npm run migrate:tenancy -- --apply   # writes the changes
```

It also resets managers who still have the old shared default password. They need
a new invite link. Everyone has to sign in again if you change `JWT_SECRET`.

# SkillLive

Start the backend in one terminal:
    cd server
    npm ci
    copy .env.example .env
    npm run dev

Start the frontend in a second terminal from this folder:
    npm run dev

Open the Vite address printed by the frontend and choose Sign up or Log in.
The example server settings use PostgreSQL role skilllive, password devpass, and database skilllive. Adjust server/.env if your local database differs.
LiveKit and SMTP need provider credentials. The existing video screen still uses Jitsi.
## Faculty approval

New accounts start as students. To request teaching access, log in as a student and submit the faculty form from Profile. An administrator reviews the institution, department, institutional email, and verification details before approving the request. Approved accounts can choose Faculty at login and use the Faculty Mode switch to create classes.

To bootstrap the first administrator on a local installation, first register your own account. Then, from the server folder, run:

    npm run set-role -- your-email@example.com admin

Sign out and back in after changing your role. Keep administrator access limited to trusted people.
Admins can add trusted moderator accounts from the Admin page using an existing student account email. Moderators can share faculty application reviews; only admins can add or remove moderators. The current dashboard does not include a report-review screen.
See the repository-level README and the documentation folder for the full system overview, admin guide, and policy draft.

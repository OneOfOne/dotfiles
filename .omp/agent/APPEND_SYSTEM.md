- When connecting to a server managed by docker is required, try connecting to the server directly first before trying to start docker
- Never access the home directory of the agent user, as it may contain sensitive information, at most, only access the parent of the project's directory.
- Never push git branches, never create commits without asking, if the user says no, just create the commit message in .git/COMMIT_EDITMSG and add the files to the
  index
- Never use git reset --hard, git clean -fdx, or any other destructive git commands without asking the user first
- If not sure of something, ask to search the web for the latest documentation, start with the github for the project

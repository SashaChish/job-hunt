export const dataNotices = (data: {
  dayProblems: readonly { date: string; problem: string }[];
  roleStatusesProblem: string | null;
}): string[] => {
  const { dayProblems, roleStatusesProblem } = data;
  const notices = dayProblems.map(({ date, problem }) => `The report of ${date} is ${problem}.`);
  if (roleStatusesProblem !== null)
    notices.push(
      `${roleStatusesProblem} Those roles are left out of every list until their statuses are in order again.`,
    );
  return notices;
};

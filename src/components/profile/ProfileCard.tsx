type ProfileCardProps = {
  profile: { name: string; major: string | null; gradYear: number | null; interests: string[] };
  headingLevel?: "h1" | "h2";
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return letters.map((part) => part?.charAt(0).toUpperCase() ?? "").join("");
}

// Display only (Server Component friendly). Never takes email or account fields.
export function ProfileCard({ profile, headingLevel = "h2" }: ProfileCardProps) {
  const Heading = headingLevel;
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div
        aria-hidden="true"
        className="flex size-28 items-center justify-center rounded-full bg-primary-soft font-heading text-4xl font-extrabold text-primary"
      >
        {initials(profile.name)}
      </div>
      <Heading className="text-3xl font-extrabold text-ink">{profile.name}</Heading>
      {profile.major || profile.gradYear ? (
        <div className="text-muted">
          {profile.major ? <p>{profile.major}</p> : null}
          {profile.gradYear ? <p>Class of {profile.gradYear}</p> : null}
        </div>
      ) : null}
      {profile.interests.length > 0 ? (
        <ul aria-label="Interests" className="flex flex-wrap justify-center gap-2">
          {profile.interests.map((interest) => (
            <li key={interest} className="rounded-full bg-primary-soft px-4 py-1.5 font-bold text-primary">
              {interest}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

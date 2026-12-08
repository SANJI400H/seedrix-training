export function SectionHeading({
  title,
  intro,
  light = false,
}: {
  title: string;
  intro?: string;
  light?: boolean;
}) {
  return (
    <div className="max-w-3xl">
      <h2
        className={`text-3xl font-bold leading-[1.1] sm:text-5xl ${light ? "text-seedrix-white" : "text-seedrix-darkest"}`}
      >
        {title}
      </h2>
      {intro ? (
        <p className={`mt-5 max-w-2xl text-lg leading-relaxed ${light ? "text-seedrix-white/75" : "text-seedrix-black/70"}`}>
          {intro}
        </p>
      ) : null}
    </div>
  );
}

import { Plate } from "./Plate";

export interface TimelineEntry {
  id: string | number;
  text: string;
  time: string;
}

interface TimelineProps {
  title: string;
  entries: TimelineEntry[];
}

export function Timeline({ title, entries }: TimelineProps) {
  if (entries.length === 0) return null;

  return (
    <Plate title={title}>
      <ol className="sb-timeline">
        {entries.map((entry) => (
          <li key={entry.id}>
            <p>{entry.text}</p>
            <p className="sb-small sb-soft">{entry.time}</p>
          </li>
        ))}
      </ol>
    </Plate>
  );
}

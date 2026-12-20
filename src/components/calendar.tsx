import {
  days,
  timeLabel,
  inBlock,
  singleBlock,
  type Chosen,
} from "@/lib/domain";
export default function Calendar({
  chosen,
  block,
  term,
}: {
  chosen: Chosen[];
  block: "A" | "B";
  term?: string;
}) {
  const items = chosen.filter((c) => inBlock(c.section, block, term));
  const meetings = items.flatMap((item) =>
    item.section.meetings.map((meeting) => ({ ...item, meeting })),
  );
  const start = Math.min(
    8 * 60,
    ...meetings.map((e) => Math.floor(e.meeting.start / 60) * 60),
  );
  const end = Math.max(
    18 * 60,
    ...meetings.map((e) => Math.ceil(e.meeting.end / 60) * 60),
  );
  const shownDays = Math.max(5, ...meetings.map((e) => e.meeting.day));
  return (
    <section className="calendar-section">
      <div className="section-heading">
        <h3>{singleBlock(term) ? "Bloque único" : `Bloque ${block}`}</h3>
        <span>
          {items.reduce((sum, item) => sum + item.course.credits, 0)} créditos ·{" "}
          {items.length} cursos
        </span>
      </div>
      <div className="calendar-scroll">
        <div className="calendar" style={{ minWidth: shownDays * 110 + 50 }}>
          <div
            className="calendar-head"
            style={{ gridTemplateColumns: `48px repeat(${shownDays}, 1fr)` }}
          >
            <span>HORA</span>
            {days.slice(0, shownDays).map((d) => (
              <span key={d}>{d.slice(0, 3).toUpperCase()}</span>
            ))}
          </div>
          <div
            className="calendar-body"
            style={{
              height: `calc(${end - start} * var(--minute-height, .8px))`,
              gridTemplateColumns: `48px repeat(${shownDays}, 1fr)`,
            }}
          >
            <div className="time-axis">
              {Array.from({ length: (end - start) / 60 + 1 }, (_, i) => (
                <span
                  style={{
                    top: `calc(${i * 60} * var(--minute-height, .8px))`,
                  }}
                  key={i}
                >
                  {timeLabel(start + i * 60)}
                </span>
              ))}
            </div>
            {days.slice(0, shownDays).map((day, i) => (
              <div className="day-lane" key={day}>
                {meetings
                  .filter((item) => item.meeting.day === i + 1)
                  .map((item, index) => (
                    <div
                      className={`calendar-event course-color-${
                        Math.max(
                          0,
                          chosen.findIndex(
                            (c) => c.course.id === item.course.id,
                          ),
                        ) % 4
                      }`}
                      key={`${item.section.id}-${index}`}
                      style={{
                        top: `calc(${item.meeting.start - start} * var(--minute-height, .8px))`,
                        height: `max(14px, calc(${item.meeting.end - item.meeting.start} * var(--minute-height, .8px) - 3px))`,
                      }}
                      title={`${item.course.name} · ${item.section.teacher} · ${item.meeting.modality}`}
                    >
                      <strong>{item.course.name}</strong>
                      <span>
                        {timeLabel(item.meeting.start)}–
                        {timeLabel(item.meeting.end)}
                      </span>
                      <small>
                        NRC {item.section.nrc} · {item.meeting.modality}
                      </small>
                    </div>
                  ))}
              </div>
            ))}
          </div>
        </div>
      </div>
      {!items.length && (
        <p className="calendar-empty">
          Aún no has seleccionado cursos para este bloque.
        </p>
      )}
      <div className="mobile-agenda">
        {meetings
          .sort(
            (a, b) =>
              a.meeting.day - b.meeting.day ||
              a.meeting.start - b.meeting.start,
          )
          .map((item, index) => (
            <div key={index}>
              <span>
                {days[item.meeting.day - 1]}
                <br />
                <strong>
                  {timeLabel(item.meeting.start)}–{timeLabel(item.meeting.end)}
                </strong>
              </span>
              <p>
                <strong>{item.course.name}</strong>
                <small>
                  NRC {item.section.nrc} · {item.section.teacher} ·{" "}
                  {item.meeting.modality}
                </small>
              </p>
            </div>
          ))}
      </div>
    </section>
  );
}

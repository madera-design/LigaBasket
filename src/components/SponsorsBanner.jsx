import { SPONSORS } from '../config/sponsors'

const SECONDS_PER_SPONSOR = 6
const MIN_ITEMS_PER_HALF = 15 // suficientes para cubrir pantallas muy anchas

export default function SponsorsBanner() {
  if (SPONSORS.length === 0) return null

  // La cinta son dos mitades idénticas: al recorrer una, vuelve al inicio sin que se note
  const copiesPerHalf = Math.ceil(MIN_ITEMS_PER_HALF / SPONSORS.length)
  const copies = Array.from({ length: copiesPerHalf * 2 }, (_, i) => i)
  const duration = SPONSORS.length * copiesPerHalf * SECONDS_PER_SPONSOR

  return (
    <section
      aria-label="Patrocinadores"
      className="pt-4 pb-10 overflow-hidden motion-reduce:overflow-x-auto
                 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]
                 motion-reduce:[mask-image:none]"
    >
      <div
        className="flex w-max animate-marquee hover:[animation-play-state:paused] motion-reduce:animate-none"
        style={{ animationDuration: `${duration}s` }}
      >
        {copies.map((copy) => (
          <ul
            key={copy}
            aria-hidden={copy > 0}
            className={`flex shrink-0 ${copy > 0 ? 'motion-reduce:hidden' : ''}`}
          >
            {SPONSORS.map(({ name, image }) => (
              <li key={image} className="shrink-0 px-3 md:px-5 py-2">
                <img
                  src={image}
                  alt={name}
                  className="h-36 md:h-48 w-auto max-w-none rounded-xl transition-transform duration-300 hover:scale-105"
                />
              </li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  )
}

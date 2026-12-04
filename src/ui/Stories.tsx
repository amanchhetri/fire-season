import { moveTo } from '../map/camera';
import { applyStory, STORIES } from '../state/stories';
import { useFires } from '../state/store';

/** `onPick` runs after a story is applied; the phone layout uses it to close the controls sheet. */
export default function Stories({ onPick }: { onPick?: () => void }) {
  const axis = useFires((s) => s.axis);
  const filters = useFires((s) => s.filters);
  const apply = useFires((s) => s.applyStory);

  return (
    <nav className="stories" aria-label="Story views">
      {STORIES.map((story) => {
        const available = applyStory(story, axis, filters) !== null;
        return (
          <button
            key={story.id}
            type="button"
            className="story"
            data-testid={`story-${story.id}`}
            disabled={!available}
            title={available ? story.blurb : 'Load a year first'}
            onClick={() => {
              const s = apply(story.id);
              if (s) moveTo(s.view);
              onPick?.();
            }}
          >
            <span className="story-label">{story.label}</span>
            <span className="story-blurb">{available ? story.blurb : 'Load a year first'}</span>
          </button>
        );
      })}
    </nav>
  );
}

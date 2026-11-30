export interface SceneTotalProps {
  count: number;
}

/** Scene total, "1 scene" or "N scenes", shared by the List_Summary and the Scenes_Header (Req 11.1, 11.6, 11.7). */
export function SceneTotal({ count }: SceneTotalProps) {
  return (
    <span className="sb-list__total">
      <strong data-testid="storyboard-total">{count}</strong> {count === 1 ? 'scene' : 'scenes'}
    </span>
  );
}

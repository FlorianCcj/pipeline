export type ExampleListItem = {
  id: string;
  label: string;
};

export function ExampleList({ items }: { items: ExampleListItem[] }) {
  if (items.length === 0) {
    return <p>Aucun élément</p>;
  }

  return (
    <ul>
      {items.map((item) => (
        <li key={item.id}>{item.label}</li>
      ))}
    </ul>
  );
}

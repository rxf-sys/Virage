import { PARTS_ITEM } from '../app/navigation';
import { PageHeader } from '../components/PageHeader';
import { ShoppingList } from '../components/parts/ShoppingList';
import { StockList } from '../components/parts/StockList';

export function PartsPage() {
  return (
    <div className="page">
      <PageHeader back={{ to: '/projects', label: 'Projekte' }} title={PARTS_ITEM.label} description="Fehlende Teile aller Projekte und das Verbrauchsmaterial in der Garage." />
      <ShoppingList />
      <StockList />
    </div>
  );
}

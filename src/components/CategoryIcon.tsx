import {
  Backpack,
  Bed,
  BookOpen,
  Dog,
  Dumbbell,
  Heart,
  Home,
  Music,
  Palette,
  Sparkles,
  Sun,
  Utensils,
} from 'lucide-react';

export function CategoryIcon({
  name,
  className = 'w-4 h-4',
}: {
  name: string;
  className?: string;
}) {
  switch (name) {
    case 'book-open':
      return <BookOpen className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'utensils':
      return <Utensils className={className} />;
    case 'bed':
      return <Bed className={className} />;
    case 'music':
      return <Music className={className} />;
    case 'dumbbell':
      return <Dumbbell className={className} />;
    case 'palette':
      return <Palette className={className} />;
    case 'dog':
      return <Dog className={className} />;
    case 'backpack':
      return <Backpack className={className} />;
    case 'sun':
      return <Sun className={className} />;
    case 'home':
    default:
      return <Home className={className} />;
  }
}

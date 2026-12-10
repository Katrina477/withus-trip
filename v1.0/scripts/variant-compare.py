from PIL import Image
from pathlib import Path
root = Path(__file__).resolve().parents[1] / 'screenshots' / 'variant'
for name, reference, actual, size in [
    ('wallet', '06.png', 'wallet-370.png', (370, 828)),
    ('together', '02.png', 'together-comparison.png', (390, 886)),
    ('form', '04.png', 'form-comparison.png', (390, 891)),
]:
    ref = Image.open(root / 'references' / reference).convert('RGB').resize(size, Image.Resampling.LANCZOS)
    rendered = Image.open(root / actual).convert('RGB')
    assert rendered.size == size, (actual, rendered.size)
    ref.save(root / f'{name}-reference-normalized.png')
    comparison = Image.new('RGB', (size[0] * 2, size[1]), '#f8f7f2')
    comparison.paste(ref, (0, 0))
    comparison.paste(rendered, (size[0], 0))
    comparison.save(root / f'{name}-side-by-side.png')
    Image.blend(ref, rendered, 0.5).save(root / f'{name}-overlay.png')

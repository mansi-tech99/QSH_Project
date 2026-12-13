'use client';

import { useQuery } from '@tanstack/react-query';
import { ImagePlus, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiError } from '@/lib/api-client';

interface VariantDraft {
  sku: string;
  name: string;
  size: string;
  color: string;
  initialStock: number;
}

export interface ProductInitialData {
  id: string;
  name: string;
  sku: string;
  brand: string;
  categoryId: string;
  shortDescription?: string | null;
  description: string;
  mrp: number | string;
  sellingPrice: number | string;
  costPrice: number | string;
  gstRate: number | string;
  weightGrams: number;
  isPublished: boolean;
  isFeatured: boolean;
  isSpecialOffer: boolean;
  specifications?: Record<string, string>;
  images?: Array<{ url: string; cloudinaryPublicId?: string | null; isPrimary: boolean }>;
}

export function ProductForm({ initial }: { initial?: ProductInitialData }) {
  const router = useRouter();
  const isEdit = Boolean(initial);

  const { data: categories } = useQuery({
    queryKey: ['admin-categories-select'],
    queryFn: () =>
      apiRequest<Array<{ id: string; name: string; parent?: { name: string } | null }>>(
        '/admin/categories',
      ),
  });

  const [name, setName] = useState(initial?.name || '');
  const [sku, setSku] = useState(initial?.sku || '');
  const [brand, setBrand] = useState(initial?.brand || '');
  const [categoryId, setCategoryId] = useState(initial?.categoryId || '');
  const [shortDescription, setShortDescription] = useState(initial?.shortDescription || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [mrp, setMrp] = useState(String(initial?.mrp ?? ''));
  const [sellingPrice, setSellingPrice] = useState(String(initial?.sellingPrice ?? ''));
  const [costPrice, setCostPrice] = useState(String(initial?.costPrice ?? '0'));
  const [gstRate, setGstRate] = useState(String(initial?.gstRate ?? '18'));
  const [weightGrams, setWeightGrams] = useState(String(initial?.weightGrams ?? '500'));
  const [initialStock, setInitialStock] = useState('25');
  const [isPublished, setIsPublished] = useState(initial?.isPublished ?? true);
  const [isFeatured, setIsFeatured] = useState(initial?.isFeatured ?? false);
  const [isSpecialOffer, setIsSpecialOffer] = useState(initial?.isSpecialOffer ?? false);

  const [specRows, setSpecRows] = useState<Array<{ key: string; val: string }>>(
    initial?.specifications
      ? Object.entries(initial.specifications).map(([key, val]) => ({ key, val: String(val) }))
      : [{ key: 'Warranty', val: '1 Year' }],
  );

  const [images, setImages] = useState<Array<{ url: string; cloudinaryPublicId?: string; isPrimary: boolean }>>(
    initial?.images?.map((i) => ({
      url: i.url,
      cloudinaryPublicId: i.cloudinaryPublicId || undefined,
      isPrimary: i.isPrimary,
    })) || [],
  );
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [uploading, setUploading] = useState(false);

  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [saving, setSaving] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploaded = await apiRequest<{ url: string; publicId: string; mode: string }>(
        '/admin/media/upload',
        { method: 'POST', body: formData },
      );

      if (isEdit && initial) {
        await apiRequest(`/admin/products/${initial.id}/images`, {
          method: 'POST',
          body: JSON.stringify({
            url: uploaded.url,
            cloudinaryPublicId: uploaded.publicId,
            isPrimary: images.length === 0,
          }),
        });
      }

      setImages((prev) => [
        ...prev,
        { url: uploaded.url, cloudinaryPublicId: uploaded.publicId, isPrimary: prev.length === 0 },
      ]);
      toast.success(`Image uploaded (${uploaded.mode} storage)`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Image upload failed');
    } finally {
      setUploading(false);
    }
  };

  const addImageUrl = async () => {
    if (!imageUrlInput.trim()) return;
    if (isEdit && initial) {
      await apiRequest(`/admin/products/${initial.id}/images`, {
        method: 'POST',
        body: JSON.stringify({ url: imageUrlInput.trim(), isPrimary: images.length === 0 }),
      });
    }
    setImages((prev) => [...prev, { url: imageUrlInput.trim(), isPrimary: prev.length === 0 }]);
    setImageUrlInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const specifications: Record<string, string> = {};
      for (const row of specRows) {
        if (row.key.trim()) specifications[row.key.trim()] = row.val;
      }

      if (isEdit && initial) {
        await apiRequest(`/admin/products/${initial.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name,
            brand,
            categoryId,
            shortDescription,
            description,
            specifications,
            mrp: Number(mrp),
            sellingPrice: Number(sellingPrice),
            costPrice: Number(costPrice),
            gstRate: Number(gstRate),
            weightGrams: Number(weightGrams),
            isPublished,
            isFeatured,
            isSpecialOffer,
          }),
        });
        toast.success('Product updated');
      } else {
        await apiRequest('/admin/products', {
          method: 'POST',
          body: JSON.stringify({
            name,
            sku,
            brand,
            categoryId,
            shortDescription,
            description,
            specifications,
            mrp: Number(mrp),
            sellingPrice: Number(sellingPrice),
            costPrice: Number(costPrice),
            gstRate: Number(gstRate),
            weightGrams: Number(weightGrams),
            initialStock: Number(initialStock),
            isPublished,
            isFeatured,
            isSpecialOffer,
            images,
            variants: variants.length > 0 ? variants : undefined,
          }),
        });
        toast.success('Product published to QSH Store');
      }

      router.push('/admin/products');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to save product');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Product Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium">Product Name</label>
                <Input value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">SKU</label>
                <Input
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  disabled={isEdit}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Brand</label>
                <Input value={brand} onChange={(e) => setBrand(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Category</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  required
                  className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
                >
                  <option value="">Select category</option>
                  {(categories ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.parent ? `${c.parent.name} → ` : ''}
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Short Summary</label>
              <Input
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                placeholder="One-line highlight shown in quick view & cards"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Full Description</label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm"
              />
            </div>

            {/* Specifications */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium">Technical Specifications</label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setSpecRows((prev) => [...prev, { key: '', val: '' }])}
                >
                  <Plus className="h-3.5 w-3.5" /> Add Spec
                </Button>
              </div>
              {specRows.map((row, idx) => (
                <div key={idx} className="flex gap-2">
                  <Input
                    placeholder="Key (e.g. Battery)"
                    value={row.key}
                    onChange={(e) =>
                      setSpecRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, key: e.target.value } : r)),
                      )
                    }
                  />
                  <Input
                    placeholder="Value (e.g. 45 Hours)"
                    value={row.val}
                    onChange={(e) =>
                      setSpecRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, val: e.target.value } : r)),
                      )
                    }
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => setSpecRows((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-4 w-4 text-rose-500" />
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Pricing, Stock, Images */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pricing & Inventory</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium">MRP (₹)</label>
                  <Input type="number" step="0.01" value={mrp} onChange={(e) => setMrp(e.target.value)} required />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Selling Price (₹)</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Cost Price (₹)</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">GST Rate (%)</label>
                  <Input type="number" value={gstRate} onChange={(e) => setGstRate(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Weight (grams)</label>
                  <Input
                    type="number"
                    value={weightGrams}
                    onChange={(e) => setWeightGrams(e.target.value)}
                  />
                </div>
                {!isEdit && (
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Initial Stock</label>
                    <Input
                      type="number"
                      value={initialStock}
                      onChange={(e) => setInitialStock(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-border/70 pt-3 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isPublished}
                    onChange={(e) => setIsPublished(e.target.checked)}
                  />
                  Published on Storefront
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                  />
                  Featured Product
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isSpecialOffer}
                    onChange={(e) => setIsSpecialOffer(e.target.checked)}
                  />
                  Special Offer Badge
                </label>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Product Images</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border p-4 text-xs font-medium hover:bg-secondary/40">
                <ImagePlus className="h-4 w-4 text-sky-600" />
                {uploading ? 'Uploading image...' : 'Upload Image File (Cloudinary / Local)'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileUpload}
                  disabled={uploading}
                />
              </label>

              <div className="flex gap-2">
                <Input
                  placeholder="Or paste HTTPS image URL..."
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                />
                <Button type="button" variant="outline" size="sm" onClick={addImageUrl}>
                  Add
                </Button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {images.map((img, i) => (
                  <div key={i} className="relative aspect-square overflow-hidden rounded-lg border">
                    <img src={img.url} alt="" className="h-full w-full object-cover" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {!isEdit && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Product Variants (Optional)</CardTitle>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setVariants((prev) => [
                  ...prev,
                  {
                    sku: `${sku || 'SKU'}-V${prev.length + 1}`,
                    name: '',
                    size: '',
                    color: '',
                    initialStock: 10,
                  },
                ])
              }
            >
              <Plus className="h-4 w-4" /> Add Variant
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {variants.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Leave empty for a single-SKU product, or add size/color/model variants.
              </p>
            ) : (
              variants.map((v, idx) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-5">
                  <Input
                    placeholder="Variant SKU"
                    value={v.sku}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, sku: e.target.value } : x)),
                      )
                    }
                  />
                  <Input
                    placeholder="Label (e.g. Navy / M)"
                    value={v.name}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                      )
                    }
                  />
                  <Input
                    placeholder="Color"
                    value={v.color}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x)),
                      )
                    }
                  />
                  <Input
                    placeholder="Size"
                    value={v.size}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, size: e.target.value } : x)),
                      )
                    }
                  />
                  <Input
                    type="number"
                    placeholder="Stock"
                    value={v.initialStock}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, initialStock: Number(e.target.value) } : x,
                        ),
                      )
                    }
                  />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={() => router.push('/admin/products')}>
          Cancel
        </Button>
        <Button type="submit" variant="accent" isLoading={saving}>
          {isEdit ? 'Save Product Changes' : 'Publish Product'}
        </Button>
      </div>
    </form>
  );
}

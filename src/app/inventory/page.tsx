"use client";

import React, { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Plus, MoreHorizontal, Pencil, Trash2, Search, ArrowUpDown, ArrowUp, ArrowDown, GlassWater, ChevronRight, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useDrinks, isDrinkActive } from "@/lib/hooks/use-drinks";
import { useSuppliers } from "@/lib/hooks/use-suppliers";
import { useMachines } from "@/lib/hooks/use-machines";
import {
  useDrinkSuppliers,
  useCreateDrinkSupplier,
  useUpdateDrinkSupplier,
  useDeleteDrinkSupplier,
  useMachineDrinkPrices,
  useCreateMachineDrinkPrice,
  useUpdateMachineDrinkPrice,
  useDeleteMachineDrinkPrice,
  type DrinkSupplierWithDetails,
  type MachineDrinkPriceWithDetails,
} from "@/lib/hooks/use-inventory";
import { ActionsDropdown } from "@/components/ui/actions-dropdown";

// Singapore Beverage Container Return Scheme deposit, charged per unit and not subject to GST
const BCRS_FEE_PER_UNIT = 0.1;

export default function InventoryPage() {
  return (
    <div>
      <PageHeader
        title="Inventory"
        description="Manage drink stock and machine pricing"
      />

      <Tabs defaultValue="stock" className="space-y-4">
        <TabsList>
          <TabsTrigger value="stock">Drink Stock</TabsTrigger>
          <TabsTrigger value="pricing">Machine Pricing</TabsTrigger>
        </TabsList>
        <TabsContent value="stock">
          <DrinkStockTab />
        </TabsContent>
        <TabsContent value="pricing">
          <MachinePricingTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

type SortField = "drink" | "quantity";
type SortDirection = "asc" | "desc";

interface GroupedDrink {
  drink: DrinkSupplierWithDetails["drink"];
  totalQuantity: number;
  suppliers: DrinkSupplierWithDetails[];
}

function DrinkStockTab() {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editing, setEditing] = useState<DrinkSupplierWithDetails | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<DrinkSupplierWithDetails | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [sortField, setSortField] = useState<SortField>("drink");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [expandedDrinks, setExpandedDrinks] = useState<Set<string>>(new Set());
  const [hasGST, setHasGST] = useState(false);
  const [hasBCRS, setHasBCRS] = useState(false);
  const [costPrice, setCostPrice] = useState("");
  const [discount, setDiscount] = useState("");
  const [quantity, setQuantity] = useState("");
  const [cartonSizeMode, setCartonSizeMode] = useState("24");
  const [customCartonSize, setCustomCartonSize] = useState("");

  // Units per carton: preset value, or the custom number when "custom" is selected
  const cartonSize =
    cartonSizeMode === "custom"
      ? Math.max(0, parseInt(customCartonSize) || 0)
      : parseInt(cartonSizeMode);

  const { data: drinkSuppliers, isLoading } = useDrinkSuppliers();
  const { data: drinks } = useDrinks();
  const { data: suppliers } = useSuppliers();
  const createDrinkSupplier = useCreateDrinkSupplier();
  const updateDrinkSupplier = useUpdateDrinkSupplier();
  const deleteDrinkSupplier = useDeleteDrinkSupplier();

  // Group drinks and aggregate quantities
  const groupedDrinks: GroupedDrink[] = (() => {
    if (!drinkSuppliers) return [];

    const drinkMap = new Map<string, GroupedDrink>();

    drinkSuppliers.forEach((ds) => {
      const existing = drinkMap.get(ds.drink_id);
      if (existing) {
        existing.totalQuantity += ds.quantity;
        existing.suppliers.push(ds);
      } else {
        drinkMap.set(ds.drink_id, {
          drink: ds.drink,
          totalQuantity: ds.quantity,
          suppliers: [ds],
        });
      }
    });

    return Array.from(drinkMap.values());
  })();

  // Archived drinks are hidden unless toggled on; they may still hold leftover stock
  const archivedCount = groupedDrinks.filter((group) => group.drink.is_active === false).length;

  // Filter and sort grouped data
  const filteredAndSortedData = groupedDrinks
    .filter((group) => showArchived || group.drink.is_active !== false)
    .filter((group) => {
      if (!searchQuery) return true;
      const query = searchQuery.toLowerCase();
      return (
        group.drink.name.toLowerCase().includes(query) ||
        group.suppliers.some((s) => s.supplier.name.toLowerCase().includes(query))
      );
    })
    .sort((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case "drink":
          comparison = a.drink.name.localeCompare(b.drink.name);
          break;
        case "quantity":
          comparison = a.totalQuantity - b.totalQuantity;
          break;
      }
      return sortDirection === "asc" ? comparison : -comparison;
    });

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown className="ml-1 h-4 w-4" />;
    return sortDirection === "asc"
      ? <ArrowUp className="ml-1 h-4 w-4" />
      : <ArrowDown className="ml-1 h-4 w-4" />;
  };

  const toggleExpanded = (drinkId: string) => {
    setExpandedDrinks((prev) => {
      const next = new Set(prev);
      if (next.has(drinkId)) {
        next.delete(drinkId);
      } else {
        next.add(drinkId);
      }
      return next;
    });
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const cartonQuantity = parseInt(formData.get("quantity") as string);
    const cartonCostPrice = parseFloat(formData.get("cost_price") as string);
    const discountAmount = parseFloat(formData.get("discount") as string) || 0;

    if (!cartonSize || cartonSize < 1) {
      toast.error("Please enter a valid carton size (units per carton).");
      return;
    }

    if (!cartonQuantity || cartonQuantity < 1) {
      toast.error("Please enter at least 1 carton.");
      return;
    }

    // Subtract discount, apply GST if enabled (9%) on the discounted price,
    // then add BCRS deposit per unit (not subject to GST)
    const discountedCostPrice = Math.max(0, cartonCostPrice - discountAmount);
    const gstAppliedCostPrice = hasGST ? discountedCostPrice * 1.09 : discountedCostPrice;
    const bcrsPerCarton = hasBCRS ? BCRS_FEE_PER_UNIT * cartonSize : 0;
    const finalCartonCostPrice = gstAppliedCostPrice + bcrsPerCarton;

    try {
      await createDrinkSupplier.mutateAsync({
        drink_id: formData.get("drink_id") as string,
        supplier_id: formData.get("supplier_id") as string,
        cost_price: finalCartonCostPrice / cartonSize,  // Convert to per-unit price
        quantity: cartonQuantity * cartonSize,          // Convert to units
      });
      toast.success("Stock added successfully");
      setIsCreateOpen(false);
      // Reset form state
      setCostPrice("");
      setHasGST(false);
      setHasBCRS(false);
      setDiscount("");
      setQuantity("");
      setCartonSizeMode("24");
      setCustomCartonSize("");
    } catch {
      toast.error("Failed to add stock. Please check your inputs.");
    }
  };

  const handleUpdate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editing) return;
    const formData = new FormData(e.currentTarget);

    try {
      await updateDrinkSupplier.mutateAsync({
        id: editing.id,
        data: {
          quantity: parseInt(formData.get("quantity") as string),
        },
      });
      toast.success("Inventory updated");
      setEditing(null);
    } catch {
      toast.error("Failed to update");
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    try {
      await deleteDrinkSupplier.mutateAsync(deleteConfirm.id);
      toast.success("Inventory record deleted");
      setDeleteConfirm(null);
    } catch {
      toast.error("Failed to delete. This may be linked to sales records.");
    }
  };


  const getStockBadge = (quantity: number) => {
    if (quantity === 0) return <Badge variant="destructive">Out of Stock</Badge>;
    if (quantity < 10) return <Badge variant="secondary" className="bg-yellow-100 text-yellow-800">Low Stock</Badge>;
    return <Badge variant="secondary" className="bg-green-100 text-green-800">In Stock</Badge>;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by drink or supplier..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        {archivedCount > 0 && (
          <div className="flex items-center gap-2">
            <Switch id="show-archived-stock" checked={showArchived} onCheckedChange={setShowArchived} />
            <Label htmlFor="show-archived-stock">Show archived ({archivedCount})</Label>
          </div>
        )}
        <Dialog open={isCreateOpen} onOpenChange={(open) => {
          setIsCreateOpen(open);
          if (!open) {
            // Reset form state when dialog closes
            setCostPrice("");
            setHasGST(false);
            setHasBCRS(false);
            setDiscount("");
            setQuantity("");
            setCartonSizeMode("24");
            setCustomCartonSize("");
          }
        }}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Add Stock
            </Button>
          </DialogTrigger>
          <DialogContent>
            <form onSubmit={handleCreate}>
              <DialogHeader>
                <DialogTitle>Add Drink Stock</DialogTitle>
                <DialogDescription>
                  Add stock for a drink from a supplier. If the price matches an existing record,
                  quantity will be added. If the price differs, a new batch will be created.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label>Drink</Label>
                  <Select name="drink_id" required>
                    <SelectTrigger>
                      <SelectValue placeholder="Select drink" />
                    </SelectTrigger>
                    <SelectContent>
                      {drinks?.filter(isDrinkActive).map((drink) => (
                        <SelectItem key={drink.id} value={drink.id}>
                          {drink.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label>Supplier</Label>
                  <Select name="supplier_id" required>
                    <SelectTrigger>
                      <SelectValue placeholder="Select supplier" />
                    </SelectTrigger>
                    <SelectContent>
                      {suppliers?.map((supplier) => (
                        <SelectItem key={supplier.id} value={supplier.id}>
                          {supplier.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label>Carton Size (Units per Carton)</Label>
                  <Select value={cartonSizeMode} onValueChange={setCartonSizeMode}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select carton size" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="24">24 units</SelectItem>
                      <SelectItem value="12">12 units</SelectItem>
                      <SelectItem value="6">6 units</SelectItem>
                      <SelectItem value="custom">Custom...</SelectItem>
                    </SelectContent>
                  </Select>
                  {cartonSizeMode === "custom" && (
                    <Input
                      type="number"
                      step="1"
                      min="1"
                      placeholder="Enter units per carton (e.g. 30)"
                      value={customCartonSize}
                      onChange={(e) => setCustomCartonSize(e.target.value)}
                      required
                    />
                  )}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="cost_price">Cost Price (Per Carton)</Label>
                  <Input
                    id="cost_price"
                    name="cost_price"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="48.00"
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    required
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="discount">Discount (Per Carton, before GST)</Label>
                  <Input
                    id="discount"
                    name="discount"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="has_gst">Include GST (9%)</Label>
                    <Switch
                      id="has_gst"
                      checked={hasGST}
                      onCheckedChange={setHasGST}
                    />
                  </div>
                </div>
                <div className="grid gap-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="has_bcrs">Include BCRS Deposit ($0.10/unit, no GST)</Label>
                    <Switch
                      id="has_bcrs"
                      checked={hasBCRS}
                      onCheckedChange={setHasBCRS}
                    />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="quantity">Quantity (Cartons)</Label>
                  <Input
                    id="quantity"
                    name="quantity"
                    type="number"
                    step="1"
                    min="1"
                    placeholder="1"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    required
                  />
                </div>
                {costPrice && parseFloat(costPrice) > 0 && (hasGST || hasBCRS || (discount && parseFloat(discount) > 0)) && (() => {
                  const base = parseFloat(costPrice);
                  const discountAmount = Math.min(base, parseFloat(discount) || 0);
                  const afterDiscount = base - discountAmount;
                  const gstAmount = hasGST ? afterDiscount * 0.09 : 0;
                  const afterGst = afterDiscount + gstAmount;
                  const bcrsAmount = hasBCRS ? BCRS_FEE_PER_UNIT * cartonSize : 0;
                  const perCarton = afterGst + bcrsAmount;
                  const cartons = Math.max(0, parseInt(quantity) || 0);
                  const orderTotal = perCarton * cartons;
                  return (
                    <div className="rounded-md bg-muted p-3 text-sm space-y-1">
                      <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Per Carton
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Original Cost:</span>
                        <span className="font-medium">${base.toFixed(2)}</span>
                      </div>
                      {discountAmount > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Discount:</span>
                          <span className="font-medium">-${discountAmount.toFixed(2)}</span>
                        </div>
                      )}
                      {hasGST && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">GST (9%):</span>
                          <span className="font-medium">+${gstAmount.toFixed(2)}</span>
                        </div>
                      )}
                      {bcrsAmount > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">BCRS Deposit ({cartonSize} × $0.10):</span>
                          <span className="font-medium">+${bcrsAmount.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex justify-between border-t pt-1 mt-1">
                        <span className="font-semibold">Cost / Carton:</span>
                        <span className="font-semibold">${perCarton.toFixed(2)}</span>
                      </div>
                      {cartonSize > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Cost / Unit (÷ {cartonSize}):</span>
                          <span className="font-medium">${(perCarton / cartonSize).toFixed(4)}</span>
                        </div>
                      )}
                      {cartons > 0 && cartonSize > 0 && (
                        <div className="flex justify-between border-t pt-1 mt-1">
                          <span className="font-semibold">Order Total ({cartons} carton{cartons !== 1 ? "s" : ""} = {cartons * cartonSize} units):</span>
                          <span className="font-semibold">${orderTotal.toFixed(2)}</span>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createDrinkSupplier.isPending}>
                  {createDrinkSupplier.isPending ? "Creating..." : "Create"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[40px]"></TableHead>
              <TableHead className="w-[60px]">Image</TableHead>
              <TableHead>
                <Button
                  variant="ghost"
                  className="h-8 px-2 -ml-2 font-medium"
                  onClick={() => handleSort("drink")}
                >
                  Drink
                  <SortIcon field="drink" />
                </Button>
              </TableHead>
              <TableHead>
                <Button
                  variant="ghost"
                  className="h-8 px-2 -ml-2 font-medium"
                  onClick={() => handleSort("quantity")}
                >
                  Total Qty
                  <SortIcon field="quantity" />
                </Button>
              </TableHead>
              <TableHead>Suppliers</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center">Loading...</TableCell>
              </TableRow>
            ) : filteredAndSortedData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  {searchQuery ? "No results found." : "No inventory records. Add drinks from suppliers."}
                </TableCell>
              </TableRow>
            ) : (
              filteredAndSortedData.map((group) => {
                const isExpanded = expandedDrinks.has(group.drink.id);
                return (
                  <React.Fragment key={group.drink.id}>
                    <TableRow
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => toggleExpanded(group.drink.id)}
                    >
                      <TableCell className="w-[40px]">
                        <Button variant="ghost" size="icon" className="h-6 w-6">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </Button>
                      </TableCell>
                      <TableCell>
                        {group.drink.image_url ? (
                          <img
                            src={group.drink.image_url}
                            alt={group.drink.name}
                            className="h-10 w-10 rounded object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded bg-muted">
                            <GlassWater className="h-5 w-5 text-muted-foreground/40" />
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="font-medium">
                        {group.drink.name}
                        {group.drink.is_active === false && (
                          <Badge variant="secondary" className="ml-2">Archived</Badge>
                        )}
                      </TableCell>
                      <TableCell className="font-semibold">{group.totalQuantity}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {group.suppliers.length} supplier{group.suppliers.length !== 1 ? "s" : ""}
                      </TableCell>
                      <TableCell>{getStockBadge(group.totalQuantity)}</TableCell>
                    </TableRow>
                    {isExpanded && group.suppliers.map((ds) => (
                      <TableRow key={ds.id} className="bg-muted/30">
                        <TableCell></TableCell>
                        <TableCell></TableCell>
                        <TableCell className="pl-8 text-muted-foreground">
                          {ds.supplier.name}
                        </TableCell>
                        <TableCell>{ds.quantity}</TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          @ ${ds.cost_price.toFixed(2)} each
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setEditing(ds); }}>
                                <Pencil className="mr-2 h-4 w-4" />
                                Edit
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={(e) => { e.stopPropagation(); setDeleteConfirm(ds); }}
                                className="text-destructive"
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </React.Fragment>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Edit Dialog */}
      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <form onSubmit={handleUpdate}>
            <DialogHeader>
              <DialogTitle>Edit Stock</DialogTitle>
              <DialogDescription>
                Update {editing?.drink.name} from {editing?.supplier.name}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="edit-quantity">Quantity</Label>
                <Input
                  id="edit-quantity"
                  name="quantity"
                  type="number"
                  min="0"
                  defaultValue={editing?.quantity}
                  required
                />
              </div>
              <p className="text-sm text-muted-foreground">
                Cost price: ${editing?.cost_price.toFixed(2)} (not editable)
              </p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateDrinkSupplier.isPending}>
                {updateDrinkSupplier.isPending ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <DeleteConfirmDialog
        open={!!deleteConfirm}
        onOpenChange={(open) => !open && setDeleteConfirm(null)}
        title="Delete Stock Record"
        description={
          <>
            Are you sure you want to delete {deleteConfirm?.drink.name} from {deleteConfirm?.supplier.name}?
          </>
        }
        onConfirm={handleDelete}
        isPending={deleteDrinkSupplier.isPending}
      />
    </div>
  );
}

function MachinePricingTab() {
  const [selectedMachine, setSelectedMachine] = useState<string>("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editing, setEditing] = useState<MachineDrinkPriceWithDetails | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<MachineDrinkPriceWithDetails | null>(null);

  const { data: machinePrices, isLoading } = useMachineDrinkPrices();
  const { data: drinks } = useDrinks();
  const { data: machines } = useMachines();
  const createPrice = useCreateMachineDrinkPrice();
  const updatePrice = useUpdateMachineDrinkPrice();
  const deletePrice = useDeleteMachineDrinkPrice();

  const filteredPrices = machinePrices?.filter(
    (mp) => mp.machine_id === selectedMachine
  );

  const itemCount = filteredPrices?.length ?? 0;
  const isDenseMachine = itemCount > 18;

  const selectedMachineData = machines?.find((m) => m.id === selectedMachine);

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);

    try {
      await createPrice.mutateAsync({
        machine_id: selectedMachine,
        drink_id: formData.get("drink_id") as string,
        selling_price: parseFloat(formData.get("selling_price") as string),
        is_available: true,
      });
      toast.success("Price set successfully");
      setIsCreateOpen(false);
    } catch {
      toast.error("Failed. This drink may already have a price set for this machine.");
    }
  };

  const handleUpdate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editing) return;
    const formData = new FormData(e.currentTarget);

    try {
      await updatePrice.mutateAsync({
        id: editing.id,
        data: {
          selling_price: parseFloat(formData.get("selling_price") as string),
          is_available: formData.get("is_available") === "true",
        },
      });
      toast.success("Price updated");
      setEditing(null);
    } catch {
      toast.error("Failed to update");
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    try {
      await deletePrice.mutateAsync(deleteConfirm.id);
      toast.success("Price deleted");
      setDeleteConfirm(null);
    } catch {
      toast.error("Failed to delete");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2 min-w-0">
          <Label className="whitespace-nowrap">Select Machine:</Label>
          <Select value={selectedMachine} onValueChange={setSelectedMachine}>
            <SelectTrigger className="flex-1 sm:w-[250px] sm:flex-none">
              <SelectValue placeholder="Choose a machine to manage pricing" />
            </SelectTrigger>
            <SelectContent>
              {machines?.map((machine) => (
                <SelectItem key={machine.id} value={machine.id}>
                  {machine.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {selectedMachine && (
          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Add Drink Price
              </Button>
            </DialogTrigger>
            <DialogContent>
              <form onSubmit={handleCreate}>
                <DialogHeader>
                  <DialogTitle>Set Drink Price</DialogTitle>
                  <DialogDescription>
                    Set the selling price for a drink at {selectedMachineData?.name}.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2">
                    <Label>Drink</Label>
                    <Select name="drink_id" required>
                      <SelectTrigger>
                        <SelectValue placeholder="Select drink" />
                      </SelectTrigger>
                      <SelectContent>
                        {drinks?.filter(isDrinkActive).map((drink) => (
                          <SelectItem key={drink.id} value={drink.id}>
                            {drink.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="selling_price">Selling Price</Label>
                    <Input
                      id="selling_price"
                      name="selling_price"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00"
                      required
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createPrice.isPending}>
                    {createPrice.isPending ? "Setting..." : "Set Price"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {!selectedMachine ? (
        <div className="flex h-[300px] items-center justify-center rounded-md border border-dashed">
          <p className="text-muted-foreground">
            Select a machine above to view and manage drink prices.
          </p>
        </div>
      ) : (
        /* Vending Machine Planogram - styled like reference image */
        <div className="overflow-x-auto pb-4">
          <div className={cn(
            "relative mx-auto w-full",
            isDenseMachine ? "min-w-[760px] max-w-[920px]" : "max-w-[420px]"
          )}>
            {/* Machine Frame */}
            <div className="bg-white rounded-t-3xl rounded-b-xl shadow-2xl overflow-hidden border-2 border-slate-300">
              {/* Top Frame */}
              <div className="bg-slate-200 h-4 rounded-t-3xl" />

              {/* Glass Display Section */}
              <div className="mx-3 mt-2 mb-3">
                {/* Glass Panel with Reflection */}
                <div className="relative bg-gradient-to-br from-sky-200 via-sky-100 to-sky-50 rounded-lg border-4 border-slate-400 overflow-hidden">
                  {/* Glass Reflection Effect */}
                  <div className="absolute inset-0 bg-gradient-to-br from-white/40 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute top-4 left-4 w-32 h-1 bg-white/50 rounded-full transform -rotate-45 pointer-events-none" />
                  <div className="absolute top-8 left-8 w-20 h-0.5 bg-white/30 rounded-full transform -rotate-45 pointer-events-none" />

                  {isLoading ? (
                    <div className="flex h-[320px] items-center justify-center text-muted-foreground">
                      Loading...
                    </div>
                  ) : (
                    <div className={cn(
                      "p-3 min-h-[320px]",
                      isDenseMachine ? "space-y-2" : "space-y-3"
                    )}>
                      {/* Organize drinks into rows (shelves) */}
                      {(() => {
                        const numRows = isDenseMachine ? 6 : 3;
                        const allItems = [...(filteredPrices || [])];
                        // Dense machines use more shelves so item artwork stays readable.
                        const itemsPerRow = Math.max(isDenseMachine ? 8 : 5, Math.ceil(allItems.length / numRows));
                        const rows: (MachineDrinkPriceWithDetails | null)[][] = [];

                        // Create fixed display rows to mimic the physical machine shelves.
                        for (let i = 0; i < numRows; i++) {
                          const startIdx = i * itemsPerRow;
                          rows.push(allItems.slice(startIdx, startIdx + itemsPerRow));
                        }

                        return rows.map((row, rowIndex) => (
                          <div key={rowIndex} className="relative">
                            {/* Shelf */}
                            <div
                              className={cn("grid", isDenseMachine ? "gap-2" : "gap-1.5")}
                              style={{ gridTemplateColumns: `repeat(${itemsPerRow}, minmax(0, 1fr))` }}
                            >
                              {row.map((machineDrinkPrice) => machineDrinkPrice && (
                                <div
                                  key={machineDrinkPrice.id}
                                  className={cn(
                                    "group relative cursor-pointer transition-all hover:scale-105 hover:z-10",
                                    !machineDrinkPrice.is_available && "opacity-40"
                                  )}
                                  onClick={() => setEditing(machineDrinkPrice)}
                                >
                                  {/* Drink Container */}
                                  <div className="flex flex-col items-center w-full">
                                    {/* Drink Image */}
                                    <div className={cn(
                                      "w-full flex items-end justify-center",
                                      isDenseMachine ? "h-16" : "h-20"
                                    )}>
                                      {machineDrinkPrice.drink.image_url ? (
                                        <img
                                          src={machineDrinkPrice.drink.image_url}
                                          alt={machineDrinkPrice.drink.name}
                                          className="max-h-full max-w-full object-contain drop-shadow-md"
                                        />
                                      ) : (
                                        <div className="w-10 h-18 bg-gradient-to-b from-blue-400 to-blue-600 rounded-sm shadow-md" />
                                      )}
                                    </div>
                                    {/* Price Tag */}
                                    <div className="bg-white/90 rounded px-1.5 py-0.5 mt-1 shadow-sm max-w-full">
                                      <p className="text-xs font-bold text-primary">
                                        ${machineDrinkPrice.selling_price.toFixed(2)}
                                      </p>
                                    </div>
                                  </div>
                                  {/* Unavailable Badge */}
                                  {!machineDrinkPrice.is_available && (
                                    <div className="absolute top-0 left-0">
                                      <Badge variant="destructive" className="text-[8px] px-1 py-0">
                                        Off
                                      </Badge>
                                    </div>
                                  )}
                                  {/* Hover Actions - stop clicks (incl. from the portaled menu) reaching the tile's edit handler */}
                                  <div
                                    className="absolute -top-1 -right-1 opacity-0 group-hover:opacity-100 transition-opacity z-20"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <ActionsDropdown
                                      item={machineDrinkPrice}
                                      onEdit={setEditing}
                                      onDelete={setDeleteConfirm}
                                      variant="secondary"
                                      size="sm"
                                      deleteLabel="Remove"
                                      className="h-5 w-5 rounded-full shadow"
                                    />
                                  </div>
                                </div>
                              ))}
                              {/* Empty slots to fill the row */}
                              {Array.from({ length: Math.max(0, itemsPerRow - row.length) }).map((_, i) => (
                                <div key={`empty-${rowIndex}-${i}`} className={cn(isDenseMachine ? "h-[78px]" : "h-[94px]")} />
                              ))}
                            </div>
                            {/* Shelf Bar */}
                            <div className="h-2 bg-gradient-to-b from-slate-400 to-slate-500 rounded-b shadow-inner mt-1" />
                          </div>
                        ));
                      })()}
                    </div>
                  )}
                </div>
              </div>

              {/* Lower Body - White Section */}
              <div className="bg-white px-3 pb-3">
                <div className="flex gap-3">
                  {/* Left Panel - Decorative Display */}
                  <div className="flex-1 bg-gradient-to-br from-amber-700 to-amber-900 rounded-lg h-24 flex items-center justify-center overflow-hidden shadow-inner border border-amber-600">
                    <div className="text-center">
                      <GlassWater className="h-8 w-8 text-amber-300 mx-auto" />
                      <p className="text-amber-200 text-xs font-semibold mt-1">{selectedMachineData?.name}</p>
                    </div>
                  </div>

                  {/* Right Panel - Controls */}
                  <div className="w-28 space-y-3">
                    {/* Coin Slot */}
                    <div className="bg-slate-700 rounded h-6 flex items-center justify-center">
                      <div className="w-10 h-1.5 bg-slate-500 rounded-full" />
                    </div>
                    {/* Bill Slot */}
                    <div className="bg-slate-700 rounded h-4 flex items-center justify-center">
                      <div className="w-14 h-0.5 bg-slate-500" />
                    </div>
                  </div>
                </div>

                {/* Dispensing Slot */}
                <div className="mt-3 bg-slate-800 rounded-lg h-10 flex items-center justify-center shadow-inner border-2 border-slate-700">
                  <div className="bg-slate-900 w-[90%] h-6 rounded flex items-center justify-center">
                  </div>
                </div>
              </div>
            </div>

            {/* Machine Legs */}
            <div className="flex justify-between px-6">
              <div className="w-8 h-6 bg-slate-400 rounded-b-lg shadow-md" />
              <div className="w-8 h-6 bg-slate-400 rounded-b-lg shadow-md" />
            </div>

            {/* Shadow Effect */}
            <div className="absolute -bottom-4 left-4 right-4 h-4 bg-black/20 rounded-full blur-md -z-10" />
          </div>
        </div>
      )}

      {/* Edit Dialog */}
      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <form onSubmit={handleUpdate}>
            <DialogHeader>
              <DialogTitle>Edit Price</DialogTitle>
              <DialogDescription>
                Update {editing?.drink.name} at {editing?.machine.name}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="edit-selling_price">Selling Price</Label>
                <Input
                  id="edit-selling_price"
                  name="selling_price"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={editing?.selling_price}
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label>Available for Sale</Label>
                <Select name="is_available" defaultValue={editing?.is_available ? "true" : "false"}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="true">Yes</SelectItem>
                    <SelectItem value="false">No</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updatePrice.isPending}>
                {updatePrice.isPending ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <DeleteConfirmDialog
        open={!!deleteConfirm}
        onOpenChange={(open) => !open && setDeleteConfirm(null)}
        title="Delete Price"
        description={
          <>
            Remove {deleteConfirm?.drink.name} from {deleteConfirm?.machine.name}?
          </>
        }
        onConfirm={handleDelete}
        isPending={deletePrice.isPending}
      />
    </div>
  );
}

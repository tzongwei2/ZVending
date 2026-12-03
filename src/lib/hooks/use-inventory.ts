"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { InsertTables, UpdateTables } from "@/types/database";
import { createClient } from "@/lib/supabase/client";
import {
  createFetchAllQuery,
  createInsertMutation,
  createUpdateMutation,
  createDeleteMutation,
} from "./crud-hooks-factory";

// Drink-Supplier inventory (cost price and quantity)
export type DrinkSupplierWithDetails = {
  id: string;
  drink_id: string;
  supplier_id: string;
  cost_price: number;
  quantity: number;
  created_at: string;
  updated_at: string;
  drink: { id: string; name: string; image_url: string | null; is_active?: boolean };
  supplier: { id: string; name: string };
};

const drinkSupplierSelect = `
  *,
  drink:drinks(id, name, image_url, is_active),
  supplier:suppliers(id, name)
`;

export function useDrinkSuppliers() {
  return useQuery({
    queryKey: ["drink_suppliers"],
    queryFn: createFetchAllQuery<DrinkSupplierWithDetails>("drink_suppliers", {
      select: drinkSupplierSelect,
      orderBy: "created_at",
      ascending: false,
    }),
  });
}

export function useCreateDrinkSupplier() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: InsertTables<"drink_suppliers">) => {
      const supabase = createClient();

      // cost_price is DECIMAL(10, 2) in the database, so round before matching -
      // an unrounded value (e.g. 0.8204583333) never equals the stored 0.82 and
      // would create a duplicate row at the same displayed price.
      const costPrice = Math.round(data.cost_price * 100) / 100;
      const payload = { ...data, cost_price: costPrice };

      // Check if drink-supplier combo exists with same cost_price
      const { data: matches, error: fetchError } = await supabase
        .from("drink_suppliers")
        .select("id, quantity, cost_price")
        .eq("drink_id", data.drink_id)
        .eq("supplier_id", data.supplier_id)
        .eq("cost_price", costPrice)
        .order("created_at", { ascending: true })
        .limit(1);

      if (fetchError) {
        throw fetchError;
      }

      const existing = matches?.[0];

      if (existing) {
        // Same price exists - update quantity
        const { data: updated, error: updateError } = await supabase
          .from("drink_suppliers")
          .update({ quantity: existing.quantity + (data.quantity ?? 0) })
          .eq("id", existing.id)
          .select()
          .single();

        if (updateError) throw updateError;
        return updated;
      } else {
        // Different price or doesn't exist - create new record
        const { data: inserted, error: insertError } = await supabase
          .from("drink_suppliers")
          .insert(payload)
          .select()
          .single();

        if (insertError) throw insertError;
        return inserted;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["drink_suppliers"] });
    },
  });
}

export function useUpdateDrinkSupplier() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createUpdateMutation<UpdateTables<"drink_suppliers">>("drink_suppliers"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["drink_suppliers"] });
    },
  });
}

export function useDeleteDrinkSupplier() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createDeleteMutation("drink_suppliers"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["drink_suppliers"] });
    },
  });
}

// Machine-Drink prices (selling prices)
export type MachineDrinkPriceWithDetails = {
  id: string;
  machine_id: string;
  drink_id: string;
  selling_price: number;
  is_available: boolean;
  created_at: string;
  updated_at: string;
  machine: { id: string; name: string };
  drink: { id: string; name: string; image_url: string | null };
};

const machineDrinkPriceSelect = `
  *,
  machine:vending_machines(id, name),
  drink:drinks(id, name, image_url)
`;

export function useMachineDrinkPrices() {
  return useQuery({
    queryKey: ["machine_drink_prices"],
    queryFn: createFetchAllQuery<MachineDrinkPriceWithDetails>("machine_drink_prices", {
      select: machineDrinkPriceSelect,
      orderBy: "created_at",
      ascending: false,
    }),
  });
}

export function useCreateMachineDrinkPrice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createInsertMutation<InsertTables<"machine_drink_prices">>("machine_drink_prices"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["machine_drink_prices"] });
    },
  });
}

export function useUpdateMachineDrinkPrice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createUpdateMutation<UpdateTables<"machine_drink_prices">>("machine_drink_prices"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["machine_drink_prices"] });
    },
  });
}

export function useDeleteMachineDrinkPrice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createDeleteMutation("machine_drink_prices"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["machine_drink_prices"] });
    },
  });
}

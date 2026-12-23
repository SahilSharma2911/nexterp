"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { ListQuery } from "@/lib/api-list";
import * as departmentsApi from "./api";
import type { DepartmentFormValues } from "./schema";

export const departmentKeys = {
  all: ["departments"] as const,
  lists: () => [...departmentKeys.all, "list"] as const,
  list: (params: ListQuery) => [...departmentKeys.lists(), params] as const,
  detail: (id: string) => [...departmentKeys.all, "detail", id] as const,
};

export function useDepartments(params: ListQuery) {
  return useQuery({
    queryKey: departmentKeys.list(params),
    queryFn: () => departmentsApi.fetchDepartments(params),
    placeholderData: keepPreviousData,
  });
}

export function useDepartmentOptions() {
  return useQuery({
    queryKey: [...departmentKeys.all, "options"] as const,
    queryFn: () => departmentsApi.fetchDepartmentOptions(),
    staleTime: 5 * 60_000,
  });
}

export function useDepartment(id?: string) {
  return useQuery({
    queryKey: departmentKeys.detail(id ?? ""),
    queryFn: () => departmentsApi.fetchDepartment(id as string),
    enabled: !!id,
  });
}

export function useCreateDepartment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: DepartmentFormValues) => departmentsApi.createDepartment(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: departmentKeys.all });
      qc.invalidateQueries({ queryKey: ["users"] });
      toast.success("Department created");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateDepartment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: DepartmentFormValues }) =>
      departmentsApi.updateDepartment(id, values),
    onSuccess: (row) => {
      qc.invalidateQueries({ queryKey: departmentKeys.all });
      qc.invalidateQueries({ queryKey: ["users"] });
      qc.setQueryData(departmentKeys.detail(row.id), row);
      toast.success("Department updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteDepartment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => departmentsApi.deleteDepartment(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: departmentKeys.all });
      qc.invalidateQueries({ queryKey: ["users"] });
      toast.success("Department deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

import { api } from "@/lib/axios";
import type { ListQuery, ListResponse } from "@/lib/api-list";
import type {
  UserCreateValues,
  UserCreated,
  UserRow,
  UserUpdateValues,
} from "./schema";

export type UserOption = { id: string; name: string; email: string; role: string };

export async function fetchUsers(params: ListQuery) {
  const { data } = await api.get<ListResponse<UserRow>>("/users", { params });
  return data;
}

export async function fetchUserOptions() {
  const { data } = await api.get<UserOption[]>("/users/options");
  return data;
}

export async function fetchUser(id: string) {
  const { data } = await api.get<UserRow>(`/users/${id}`);
  return data;
}

export async function createUser(values: UserCreateValues) {
  const { data } = await api.post<UserCreated>("/users", values);
  return data;
}

export async function updateUser(id: string, values: UserUpdateValues) {
  const { data } = await api.patch<UserRow>(`/users/${id}`, values);
  return data;
}

export async function deleteUser(id: string) {
  await api.delete(`/users/${id}`);
}

// Gerado a partir do banco do portal (Supabase). Não edite à mão:
// regenere depois de cada migração em supabase/migrations.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      ajustes_saldo: {
        Row: {
          created_at: string
          criado_por: string | null
          data: string
          grupo_id: string
          id: string
          kwh: number
          motivo: string
          unidade_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criado_por?: string | null
          data: string
          grupo_id: string
          id?: string
          kwh: number
          motivo: string
          unidade_id: string
        }
        Update: {
          created_at?: string
          criado_por?: string | null
          data?: string
          grupo_id?: string
          id?: string
          kwh?: number
          motivo?: string
          unidade_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ajustes_saldo_grupo_id_unidade_id_fkey"
            columns: ["grupo_id", "unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["grupo_id", "id"]
          },
        ]
      }
      ciclos: {
        Row: {
          calculado_em: string | null
          created_at: string
          dias: number | null
          fechado_em: string | null
          geracao_kwh: number | null
          geracao_origem: Database["public"]["Enums"]["origem_geracao"]
          grupo_id: string
          id: string
          leitura_anterior: string
          leitura_atual: string
          saldo_distribuidora_kwh: number | null
          status: Database["public"]["Enums"]["status_ciclo"]
          updated_at: string
          valor_kwh_credito: number | null
        }
        ComputedFields: never
        Insert: {
          calculado_em?: string | null
          created_at?: string
          dias?: never
          fechado_em?: string | null
          geracao_kwh?: number | null
          geracao_origem?: Database["public"]["Enums"]["origem_geracao"]
          grupo_id: string
          id?: string
          leitura_anterior: string
          leitura_atual: string
          saldo_distribuidora_kwh?: number | null
          status?: Database["public"]["Enums"]["status_ciclo"]
          updated_at?: string
          valor_kwh_credito?: number | null
        }
        Update: {
          calculado_em?: string | null
          created_at?: string
          dias?: never
          fechado_em?: string | null
          geracao_kwh?: number | null
          geracao_origem?: Database["public"]["Enums"]["origem_geracao"]
          grupo_id?: string
          id?: string
          leitura_anterior?: string
          leitura_atual?: string
          saldo_distribuidora_kwh?: number | null
          status?: Database["public"]["Enums"]["status_ciclo"]
          updated_at?: string
          valor_kwh_credito?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ciclos_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
        ]
      }
      faturas: {
        Row: {
          ciclo_id: string
          confianca: number | null
          consumo_kwh: number | null
          cosip: number
          created_at: string
          credito_anterior_kwh: number | null
          credito_saldo_kwh: number | null
          creditos_compensados_kwh: number
          dias_faturados: number | null
          editado_manualmente: boolean
          energia_faturada_kwh: number | null
          grupo_id: string
          id: string
          injecao_kwh: number | null
          leitura_anterior: string | null
          leitura_atual: string | null
          multas_juros: number
          percentual_fio_b: number | null
          tarifa_cheia_kwh: number | null
          tarifa_credito_kwh: number | null
          unidade_id: string
          updated_at: string
          valor_fatura: number
        }
        ComputedFields: never
        Insert: {
          ciclo_id: string
          confianca?: number | null
          consumo_kwh?: number | null
          cosip?: number
          created_at?: string
          credito_anterior_kwh?: number | null
          credito_saldo_kwh?: number | null
          creditos_compensados_kwh?: number
          dias_faturados?: number | null
          editado_manualmente?: boolean
          energia_faturada_kwh?: number | null
          grupo_id: string
          id?: string
          injecao_kwh?: number | null
          leitura_anterior?: string | null
          leitura_atual?: string | null
          multas_juros?: number
          percentual_fio_b?: number | null
          tarifa_cheia_kwh?: number | null
          tarifa_credito_kwh?: number | null
          unidade_id: string
          updated_at?: string
          valor_fatura?: number
        }
        Update: {
          ciclo_id?: string
          confianca?: number | null
          consumo_kwh?: number | null
          cosip?: number
          created_at?: string
          credito_anterior_kwh?: number | null
          credito_saldo_kwh?: number | null
          creditos_compensados_kwh?: number
          dias_faturados?: number | null
          editado_manualmente?: boolean
          energia_faturada_kwh?: number | null
          grupo_id?: string
          id?: string
          injecao_kwh?: number | null
          leitura_anterior?: string | null
          leitura_atual?: string | null
          multas_juros?: number
          percentual_fio_b?: number | null
          tarifa_cheia_kwh?: number | null
          tarifa_credito_kwh?: number | null
          unidade_id?: string
          updated_at?: string
          valor_fatura?: number
        }
        Relationships: [
          {
            foreignKeyName: "faturas_grupo_id_ciclo_id_fkey"
            columns: ["grupo_id", "ciclo_id"]
            isOneToOne: false
            referencedRelation: "ciclos"
            referencedColumns: ["grupo_id", "id"]
          },
          {
            foreignKeyName: "faturas_grupo_id_unidade_id_fkey"
            columns: ["grupo_id", "unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["grupo_id", "id"]
          },
        ]
      }
      convites: {
        Row: {
          convidado_por: string | null
          created_at: string
          email: string
          grupo_id: string
          id: string
          papel: Database["public"]["Enums"]["papel_membro"]
        }
        ComputedFields: never
        Insert: {
          convidado_por?: string | null
          created_at?: string
          email: string
          grupo_id: string
          id?: string
          papel?: Database["public"]["Enums"]["papel_membro"]
        }
        Update: {
          convidado_por?: string | null
          created_at?: string
          email?: string
          grupo_id?: string
          id?: string
          papel?: Database["public"]["Enums"]["papel_membro"]
        }
        Relationships: [
          {
            foreignKeyName: "convites_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
        ]
      }
      grupo_membros: {
        Row: {
          created_at: string
          grupo_id: string
          papel: Database["public"]["Enums"]["papel_membro"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          grupo_id: string
          papel: Database["public"]["Enums"]["papel_membro"]
          user_id: string
        }
        Update: {
          created_at?: string
          grupo_id?: string
          papel?: Database["public"]["Enums"]["papel_membro"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "grupo_membros_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
        ]
      }
      grupos: {
        Row: {
          created_at: string
          criado_por: string | null
          distribuidora: string | null
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criado_por?: string | null
          distribuidora?: string | null
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          criado_por?: string | null
          distribuidora?: string | null
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      resultados: {
        Row: {
          autoconsumo_kwh: number
          ciclo_id: string
          cosip: number
          cota_kwh: number
          creditos_compensados_kwh: number
          custo_final: number
          grupo_id: string
          kwh_comprados: number
          kwh_vendidos: number
          multas_juros: number
          percentual_cota: number
          saldo_anterior_kwh: number
          saldo_final_kwh: number
          saldo_mes_kwh: number
          status: Database["public"]["Enums"]["status_resultado"]
          transferencia_liquida: number
          unidade_id: string
          uso_solar_kwh: number
          valor_fatura: number
        }
        ComputedFields: never
        Insert: {
          autoconsumo_kwh: number
          ciclo_id: string
          cosip: number
          cota_kwh: number
          creditos_compensados_kwh: number
          custo_final: number
          grupo_id: string
          kwh_comprados: number
          kwh_vendidos: number
          multas_juros: number
          percentual_cota: number
          saldo_anterior_kwh: number
          saldo_final_kwh: number
          saldo_mes_kwh: number
          status: Database["public"]["Enums"]["status_resultado"]
          transferencia_liquida: number
          unidade_id: string
          uso_solar_kwh: number
          valor_fatura: number
        }
        Update: {
          autoconsumo_kwh?: number
          ciclo_id?: string
          cosip?: number
          cota_kwh?: number
          creditos_compensados_kwh?: number
          custo_final?: number
          grupo_id?: string
          kwh_comprados?: number
          kwh_vendidos?: number
          multas_juros?: number
          percentual_cota?: number
          saldo_anterior_kwh?: number
          saldo_final_kwh?: number
          saldo_mes_kwh?: number
          status?: Database["public"]["Enums"]["status_resultado"]
          transferencia_liquida?: number
          unidade_id?: string
          uso_solar_kwh?: number
          valor_fatura?: number
        }
        Relationships: [
          {
            foreignKeyName: "resultados_grupo_id_ciclo_id_fkey"
            columns: ["grupo_id", "ciclo_id"]
            isOneToOne: false
            referencedRelation: "ciclos"
            referencedColumns: ["grupo_id", "id"]
          },
          {
            foreignKeyName: "resultados_grupo_id_unidade_id_fkey"
            columns: ["grupo_id", "unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["grupo_id", "id"]
          },
        ]
      }
      transferencias: {
        Row: {
          ciclo_id: string
          de_unidade_id: string
          grupo_id: string
          id: string
          kwh: number
          para_unidade_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          ciclo_id: string
          de_unidade_id: string
          grupo_id: string
          id?: string
          kwh: number
          para_unidade_id: string
          valor: number
        }
        Update: {
          ciclo_id?: string
          de_unidade_id?: string
          grupo_id?: string
          id?: string
          kwh?: number
          para_unidade_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "transferencias_grupo_id_ciclo_id_fkey"
            columns: ["grupo_id", "ciclo_id"]
            isOneToOne: false
            referencedRelation: "ciclos"
            referencedColumns: ["grupo_id", "id"]
          },
          {
            foreignKeyName: "transferencias_grupo_id_de_unidade_id_fkey"
            columns: ["grupo_id", "de_unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["grupo_id", "id"]
          },
          {
            foreignKeyName: "transferencias_grupo_id_para_unidade_id_fkey"
            columns: ["grupo_id", "para_unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["grupo_id", "id"]
          },
        ]
      }
      unidades: {
        Row: {
          apelido: string
          ativa: boolean
          created_at: string
          data_protocolo_gd: string | null
          grupo_id: string
          id: string
          modalidade_gd: Database["public"]["Enums"]["modalidade_gd"] | null
          numero_uc: string | null
          percentual_cota: number | null
          tipo: Database["public"]["Enums"]["tipo_unidade"]
          tipo_ligacao: Database["public"]["Enums"]["tipo_ligacao"] | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apelido: string
          ativa?: boolean
          created_at?: string
          data_protocolo_gd?: string | null
          grupo_id: string
          id?: string
          modalidade_gd?: Database["public"]["Enums"]["modalidade_gd"] | null
          numero_uc?: string | null
          percentual_cota?: number | null
          tipo: Database["public"]["Enums"]["tipo_unidade"]
          tipo_ligacao?: Database["public"]["Enums"]["tipo_ligacao"] | null
          updated_at?: string
        }
        Update: {
          apelido?: string
          ativa?: boolean
          created_at?: string
          data_protocolo_gd?: string | null
          grupo_id?: string
          id?: string
          modalidade_gd?: Database["public"]["Enums"]["modalidade_gd"] | null
          numero_uc?: string | null
          percentual_cota?: number | null
          tipo?: Database["public"]["Enums"]["tipo_unidade"]
          tipo_ligacao?: Database["public"]["Enums"]["tipo_ligacao"] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "unidades_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      aceitar_convites: { Args: never; Returns: number }
      gravar_rateio: {
        Args: {
          p_ciclo_id: string
          p_resultados: Json
          p_transferencias: Json
        }
        Returns: undefined
      }
      membros_do_grupo: {
        Args: { p_grupo: string }
        Returns: {
          email: string
          papel: Database["public"]["Enums"]["papel_membro"]
          user_id: string
        }[]
      }
      saldo_inicial_kwh: {
        Args: { p_ciclo_id: string }
        Returns: {
          saldo_anterior_kwh: number
          unidade_id: string
        }[]
      }
    }
    Enums: {
      modalidade_gd: "GD_I" | "GD_II" | "GD_III"
      origem_geracao: "manual" | "arquivo" | "api"
      papel_membro: "dono" | "editor" | "leitor"
      status_ciclo: "rascunho" | "fechado"
      status_resultado: "A_RECEBER" | "A_PAGAR" | "NADA"
      tipo_ligacao: "MONOFASICO" | "BIFASICO" | "TRIFASICO"
      tipo_unidade: "GERADORA" | "RECEPTORA"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      modalidade_gd: ["GD_I", "GD_II", "GD_III"],
      origem_geracao: ["manual", "arquivo", "api"],
      papel_membro: ["dono", "editor", "leitor"],
      status_ciclo: ["rascunho", "fechado"],
      status_resultado: ["A_RECEBER", "A_PAGAR", "NADA"],
      tipo_ligacao: ["MONOFASICO", "BIFASICO", "TRIFASICO"],
      tipo_unidade: ["GERADORA", "RECEPTORA"],
    },
  },
} as const

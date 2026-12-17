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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      activity_types: {
        Row: {
          created_at: string
          facility_id: string | null
          id: string
          kind: string
          logo_url: string | null
          mode: string
          name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          facility_id?: string | null
          id?: string
          kind?: string
          logo_url?: string | null
          mode?: string
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          facility_id?: string | null
          id?: string
          kind?: string
          logo_url?: string | null
          mode?: string
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_types_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_types_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      app_feedback: {
        Row: {
          app_version: string | null
          body: string
          created_at: string
          id: string
          kind: string
          status: string
          tenant_id: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          body: string
          created_at?: string
          id?: string
          kind: string
          status?: string
          tenant_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          app_version?: string | null
          body?: string
          created_at?: string
          id?: string
          kind?: string
          status?: string
          tenant_id?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_feedback_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      class_enrollments: {
        Row: {
          attended: boolean | null
          class_id: string
          created_at: string
          id: string
          intent: string
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attended?: boolean | null
          class_id: string
          created_at?: string
          id?: string
          intent?: string
          status?: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attended?: boolean | null
          class_id?: string
          created_at?: string
          id?: string
          intent?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_enrollments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_enrollments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      class_guests: {
        Row: {
          attended: boolean | null
          class_id: string
          created_at: string
          created_by: string
          full_name: string
          id: string
          note: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attended?: boolean | null
          class_id: string
          created_at?: string
          created_by: string
          full_name: string
          id?: string
          note: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          attended?: boolean | null
          class_id?: string
          created_at?: string
          created_by?: string
          full_name?: string
          id?: string
          note?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_guests_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_guests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      class_templates: {
        Row: {
          active: boolean
          activity_type_id: string | null
          cancel_hours_before: number
          capacity: number
          coach_id: string | null
          coach_name: string | null
          created_at: string
          duration_min: number
          facility_id: string | null
          id: string
          min_attendees: number
          start_time: string
          tenant_id: string
          title: string
          updated_at: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          activity_type_id?: string | null
          cancel_hours_before?: number
          capacity?: number
          coach_id?: string | null
          coach_name?: string | null
          created_at?: string
          duration_min?: number
          facility_id?: string | null
          id?: string
          min_attendees?: number
          start_time: string
          tenant_id: string
          title: string
          updated_at?: string
          weekday: number
        }
        Update: {
          active?: boolean
          activity_type_id?: string | null
          cancel_hours_before?: number
          capacity?: number
          coach_id?: string | null
          coach_name?: string | null
          created_at?: string
          duration_min?: number
          facility_id?: string | null
          id?: string
          min_attendees?: number
          start_time?: string
          tenant_id?: string
          title?: string
          updated_at?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "class_templates_activity_type_id_fkey"
            columns: ["activity_type_id"]
            isOneToOne: false
            referencedRelation: "activity_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_templates_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          activity_type_id: string | null
          cancel_hours_before: number
          cancelled_reason: string | null
          capacity: number
          coach_id: string | null
          coach_name: string | null
          created_at: string
          ends_at: string
          facility_id: string | null
          id: string
          min_attendees: number
          notify_wod_at: string | null
          phases: NonNullable<Json>
          session: NonNullable<Json>
          starts_at: string
          status: string
          template_id: string | null
          tenant_id: string
          title: string
          updated_at: string
          wod_notified_at: string | null
        }
        ComputedFields: never
        Insert: {
          activity_type_id?: string | null
          cancel_hours_before?: number
          cancelled_reason?: string | null
          capacity?: number
          coach_id?: string | null
          coach_name?: string | null
          created_at?: string
          ends_at: string
          facility_id?: string | null
          id?: string
          min_attendees?: number
          notify_wod_at?: string | null
          phases?: NonNullable<Json>
          session?: NonNullable<Json>
          starts_at: string
          status?: string
          template_id?: string | null
          tenant_id: string
          title: string
          updated_at?: string
          wod_notified_at?: string | null
        }
        Update: {
          activity_type_id?: string | null
          cancel_hours_before?: number
          cancelled_reason?: string | null
          capacity?: number
          coach_id?: string | null
          coach_name?: string | null
          created_at?: string
          ends_at?: string
          facility_id?: string | null
          id?: string
          min_attendees?: number
          notify_wod_at?: string | null
          phases?: NonNullable<Json>
          session?: NonNullable<Json>
          starts_at?: string
          status?: string
          template_id?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
          wod_notified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "classes_activity_type_id_fkey"
            columns: ["activity_type_id"]
            isOneToOne: false
            referencedRelation: "activity_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "classes_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "classes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      community_events: {
        Row: {
          activity_type_ids: string[]
          allowed_plan_ids: string[]
          capacity: number | null
          categories: string[]
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string
          featured: boolean
          format: string
          id: string
          kind: string
          location: string | null
          notify_on_publish: boolean
          origin: string
          price_cents: number | null
          review_note: string | null
          scope: string
          starts_at: string
          status: string
          tenant_id: string | null
          title: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          activity_type_ids?: string[]
          allowed_plan_ids?: string[]
          capacity?: number | null
          categories?: string[]
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at: string
          featured?: boolean
          format?: string
          id?: string
          kind?: string
          location?: string | null
          notify_on_publish?: boolean
          origin?: string
          price_cents?: number | null
          review_note?: string | null
          scope?: string
          starts_at: string
          status?: string
          tenant_id?: string | null
          title: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          activity_type_ids?: string[]
          allowed_plan_ids?: string[]
          capacity?: number | null
          categories?: string[]
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string
          featured?: boolean
          format?: string
          id?: string
          kind?: string
          location?: string | null
          notify_on_publish?: boolean
          origin?: string
          price_cents?: number | null
          review_note?: string | null
          scope?: string
          starts_at?: string
          status?: string
          tenant_id?: string | null
          title?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "community_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      event_activities: {
        Row: {
          allow_partner: boolean
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string | null
          event_id: string
          id: string
          links: string[]
          location: string | null
          question: string | null
          show_participants: boolean
          starts_at: string
          tenant_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_partner?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          event_id: string
          id?: string
          links?: string[]
          location?: string | null
          question?: string | null
          show_participants?: boolean
          starts_at: string
          tenant_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          allow_partner?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          event_id?: string
          id?: string
          links?: string[]
          location?: string | null
          question?: string | null
          show_participants?: boolean
          starts_at?: string
          tenant_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_activities_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "community_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_activities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      event_activity_managers: {
        Row: {
          activity_id: string
          created_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          created_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          activity_id?: string
          created_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_activity_managers_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "event_activities"
            referencedColumns: ["id"]
          },
        ]
      }
      event_activity_participants: {
        Row: {
          activity_id: string
          answer: string | null
          created_at: string
          id: string
          intent: string
          looking_for_partner: boolean
          note: string | null
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          answer?: string | null
          created_at?: string
          id?: string
          intent: string
          looking_for_partner?: boolean
          note?: string | null
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          activity_id?: string
          answer?: string | null
          created_at?: string
          id?: string
          intent?: string
          looking_for_partner?: boolean
          note?: string | null
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_activity_participants_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "event_activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_activity_participants_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      event_ownership_claims: {
        Row: {
          created_at: string
          event_id: string
          evidence: string
          evidence_url: string
          id: string
          review_note: string | null
          reviewed_by: string | null
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          evidence: string
          evidence_url: string
          id?: string
          review_note?: string | null
          reviewed_by?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          evidence?: string
          evidence_url?: string
          id?: string
          review_note?: string | null
          reviewed_by?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_ownership_claims_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "community_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_ownership_claims_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      event_participants: {
        Row: {
          category: string | null
          created_at: string
          event_id: string
          id: string
          intent: string
          looking_for_partner: boolean
          note: string | null
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          event_id: string
          id?: string
          intent?: string
          looking_for_partner?: boolean
          note?: string | null
          tenant_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          event_id?: string
          id?: string
          intent?: string
          looking_for_partner?: boolean
          note?: string | null
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_participants_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "community_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_participants_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      event_proposals: {
        Row: {
          contact_email: string
          contact_name: string
          contact_phone: string | null
          created_at: string
          description: string | null
          ends_at: string
          event_id: string | null
          format: string
          id: string
          kind: string
          location: string
          organization: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          starts_at: string
          status: string
          submitted_by: string | null
          title: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          contact_email: string
          contact_name: string
          contact_phone?: string | null
          created_at?: string
          description?: string | null
          ends_at: string
          event_id?: string | null
          format?: string
          id?: string
          kind?: string
          location: string
          organization?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          starts_at: string
          status?: string
          submitted_by?: string | null
          title: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          contact_email?: string
          contact_name?: string
          contact_phone?: string | null
          created_at?: string
          description?: string | null
          ends_at?: string
          event_id?: string | null
          format?: string
          id?: string
          kind?: string
          location?: string
          organization?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          starts_at?: string
          status?: string
          submitted_by?: string | null
          title?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_proposals_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "community_events"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_activity_types: {
        Row: {
          activity_type_id: string
          created_at: string
          exercise_id: string
          id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          activity_type_id: string
          created_at?: string
          exercise_id: string
          id?: string
          tenant_id: string
        }
        Update: {
          activity_type_id?: string
          created_at?: string
          exercise_id?: string
          id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_activity_types_activity_type_id_fkey"
            columns: ["activity_type_id"]
            isOneToOne: false
            referencedRelation: "activity_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_activity_types_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_activity_types_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_catalog_activities: {
        Row: {
          activity_name: string
          created_at: string
          exercise_id: string
        }
        ComputedFields: never
        Insert: {
          activity_name: string
          created_at?: string
          exercise_id: string
        }
        Update: {
          activity_name?: string
          created_at?: string
          exercise_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_catalog_activities_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      exercises: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          name: string
          rm_lift: string | null
          tenant_id: string | null
          unit: string
          updated_at: string
          uses_load: boolean
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name: string
          rm_lift?: string | null
          tenant_id?: string | null
          unit?: string
          updated_at?: string
          uses_load?: boolean
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name?: string
          rm_lift?: string | null
          tenant_id?: string | null
          unit?: string
          updated_at?: string
          uses_load?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "exercises_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      facilities: {
        Row: {
          active: boolean
          approval_required: boolean
          closes_at: string
          created_at: string
          id: string
          internal: boolean
          kind: string
          name: string
          opens_at: string
          reservable: boolean
          slot_minutes: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          approval_required?: boolean
          closes_at?: string
          created_at?: string
          id?: string
          internal?: boolean
          kind: string
          name: string
          opens_at?: string
          reservable?: boolean
          slot_minutes?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          approval_required?: boolean
          closes_at?: string
          created_at?: string
          id?: string
          internal?: boolean
          kind?: string
          name?: string
          opens_at?: string
          reservable?: boolean
          slot_minutes?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "facilities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      facility_reservations: {
        Row: {
          created_at: string
          ends_at: string
          facility_id: string
          id: string
          starts_at: string
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at: string
          facility_id: string
          id?: string
          starts_at: string
          status?: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          facility_id?: string
          id?: string
          starts_at?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "facility_reservations_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facility_reservations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      gym_announcements: {
        Row: {
          audience: number
          author_name: string | null
          body: string
          created_at: string
          created_by: string | null
          hidden_at: string | null
          id: string
          reachable: number
          tenant_id: string
          title: string
          updated_at: string
          visible_until: string
        }
        ComputedFields: never
        Insert: {
          audience?: number
          author_name?: string | null
          body: string
          created_at?: string
          created_by?: string | null
          hidden_at?: string | null
          id?: string
          reachable?: number
          tenant_id: string
          title: string
          updated_at?: string
          visible_until?: string
        }
        Update: {
          audience?: number
          author_name?: string | null
          body?: string
          created_at?: string
          created_by?: string | null
          hidden_at?: string | null
          id?: string
          reachable?: number
          tenant_id?: string
          title?: string
          updated_at?: string
          visible_until?: string
        }
        Relationships: [
          {
            foreignKeyName: "gym_announcements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      gym_events: {
        Row: {
          blocks_classes: boolean
          created_at: string
          description: string | null
          ends_at: string
          id: string
          kind: string
          open_plan_ids: string[]
          starts_at: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          blocks_classes?: boolean
          created_at?: string
          description?: string | null
          ends_at: string
          id?: string
          kind?: string
          open_plan_ids?: string[]
          starts_at: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          blocks_classes?: boolean
          created_at?: string
          description?: string | null
          ends_at?: string
          id?: string
          kind?: string
          open_plan_ids?: string[]
          starts_at?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gym_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      help_requests: {
        Row: {
          created_at: string
          id: string
          message: string
          status: string
          subject: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          status?: string
          subject: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          status?: string
          subject?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "help_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      member_health_notes: {
        Row: {
          created_at: string
          notes: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          notes: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          notes?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_health_notes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_plans: {
        Row: {
          allowed_activity_type_ids: string[]
          allowed_weekdays: number[]
          classes_enabled: boolean
          created_at: string
          facility_booking_enabled: boolean
          facility_windows: NonNullable<Json>
          id: string
          monthly_class_limit: number | null
          name: string
          price_cents: number
          tenant_id: string
          trial_class_limit: number | null
          updated_at: string
          weekly_class_limit: number | null
        }
        ComputedFields: never
        Insert: {
          allowed_activity_type_ids?: string[]
          allowed_weekdays?: number[]
          classes_enabled?: boolean
          created_at?: string
          facility_booking_enabled?: boolean
          facility_windows?: NonNullable<Json>
          id?: string
          monthly_class_limit?: number | null
          name: string
          price_cents?: number
          tenant_id: string
          trial_class_limit?: number | null
          updated_at?: string
          weekly_class_limit?: number | null
        }
        Update: {
          allowed_activity_type_ids?: string[]
          allowed_weekdays?: number[]
          classes_enabled?: boolean
          created_at?: string
          facility_booking_enabled?: boolean
          facility_windows?: NonNullable<Json>
          id?: string
          monthly_class_limit?: number | null
          name?: string
          price_cents?: number
          tenant_id?: string
          trial_class_limit?: number | null
          updated_at?: string
          weekly_class_limit?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "membership_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_prefs: {
        Row: {
          created_at: string
          disabled: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          disabled?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          disabled?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          claimed_at: string | null
          created_at: string
          dedupe_key: string
          id: string
          kind: string
          read_at: string | null
          sent_at: string | null
          tenant_id: string | null
          title: string
          updated_at: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          claimed_at?: string | null
          created_at?: string
          dedupe_key: string
          id?: string
          kind: string
          read_at?: string | null
          sent_at?: string | null
          tenant_id?: string | null
          title: string
          updated_at?: string
          url?: string
          user_id: string
        }
        Update: {
          body?: string
          claimed_at?: string | null
          created_at?: string
          dedupe_key?: string
          id?: string
          kind?: string
          read_at?: string | null
          sent_at?: string | null
          tenant_id?: string | null
          title?: string
          updated_at?: string
          url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      personal_records: {
        Row: {
          created_at: string
          exercise_id: string
          id: string
          lift: string | null
          recorded_on: string
          tenant_id: string | null
          updated_at: string
          user_id: string
          value: number
          weight_kg: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_id: string
          id?: string
          lift?: string | null
          recorded_on?: string
          tenant_id?: string | null
          updated_at?: string
          user_id: string
          value: number
          weight_kg: number
        }
        Update: {
          created_at?: string
          exercise_id?: string
          id?: string
          lift?: string | null
          recorded_on?: string
          tenant_id?: string | null
          updated_at?: string
          user_id?: string
          value?: number
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "personal_records_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_activity_catalog: {
        Row: {
          active: boolean
          created_at: string
          id: string
          mode: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          mode: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          mode?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      platform_changelog: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          published: boolean
          released_on: string
          title: string
          updated_at: string
          version: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          published?: boolean
          released_on?: string
          title: string
          updated_at?: string
          version: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          published?: boolean
          released_on?: string
          title?: string
          updated_at?: string
          version?: string
        }
        Relationships: []
      }
      platform_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["platform_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["platform_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["platform_role"]
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          alias: string | null
          avatar_url: string | null
          bio: string | null
          created_at: string
          full_name: string | null
          hide_attendance: boolean
          id: string
          preferred_level_name: string | null
          show_alias: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alias?: string | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          full_name?: string | null
          hide_attendance?: boolean
          id: string
          preferred_level_name?: string | null
          show_alias?: boolean
          updated_at?: string
        }
        Update: {
          alias?: string | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          full_name?: string | null
          hide_attendance?: boolean
          id?: string
          preferred_level_name?: string | null
          show_alias?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      promo_codes: {
        Row: {
          active: boolean
          affiliate_email: string | null
          affiliate_name: string | null
          code: string
          commission_pct: number
          created_at: string
          discount_pct: number
          duration_months: number | null
          expires_at: string | null
          id: string
          max_uses: number | null
          notes: string | null
          plan_id: string | null
          updated_at: string
          uses: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          affiliate_email?: string | null
          affiliate_name?: string | null
          code: string
          commission_pct?: number
          created_at?: string
          discount_pct?: number
          duration_months?: number | null
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          notes?: string | null
          plan_id?: string | null
          updated_at?: string
          uses?: number
        }
        Update: {
          active?: boolean
          affiliate_email?: string | null
          affiliate_name?: string | null
          code?: string
          commission_pct?: number
          created_at?: string
          discount_pct?: number
          duration_months?: number | null
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          notes?: string | null
          plan_id?: string | null
          updated_at?: string
          uses?: number
        }
        Relationships: [
          {
            foreignKeyName: "promo_codes_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "saas_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_redemptions: {
        Row: {
          billing: string
          code_id: string
          created_at: string
          discount_pct: number
          id: string
          owner_id: string
          plan_id: string
          price_after_cents: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing: string
          code_id: string
          created_at?: string
          discount_pct: number
          id?: string
          owner_id: string
          plan_id: string
          price_after_cents: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          billing?: string
          code_id?: string
          created_at?: string
          discount_pct?: number
          id?: string
          owner_id?: string
          plan_id?: string
          price_after_cents?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "promo_redemptions_code_id_fkey"
            columns: ["code_id"]
            isOneToOne: false
            referencedRelation: "promo_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promo_redemptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      roadmap_items: {
        Row: {
          created_at: string
          description: string | null
          id: string
          priority: number
          sort_order: number
          status: Database["public"]["Enums"]["roadmap_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          priority?: number
          sort_order?: number
          status?: Database["public"]["Enums"]["roadmap_status"]
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          priority?: number
          sort_order?: number
          status?: Database["public"]["Enums"]["roadmap_status"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      saas_plans: {
        Row: {
          advanced_metrics: boolean
          created_at: string
          custom_domain: boolean
          facilities: boolean
          id: string
          max_activity_types: number | null
          max_gyms: number
          max_member_plans: number | null
          max_members: number | null
          max_staff: number | null
          name: string
          price_month_cents: number
          price_year_cents: number
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advanced_metrics: boolean
          created_at?: string
          custom_domain: boolean
          facilities: boolean
          id: string
          max_activity_types?: number | null
          max_gyms: number
          max_member_plans?: number | null
          max_members?: number | null
          max_staff?: number | null
          name: string
          price_month_cents: number
          price_year_cents: number
          sort_order: number
          updated_at?: string
        }
        Update: {
          advanced_metrics?: boolean
          created_at?: string
          custom_domain?: boolean
          facilities?: boolean
          id?: string
          max_activity_types?: number | null
          max_gyms?: number
          max_member_plans?: number | null
          max_members?: number | null
          max_staff?: number | null
          name?: string
          price_month_cents?: number
          price_year_cents?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      tenant_custom_roles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          permissions: string[]
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          permissions?: string[]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          permissions?: string[]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_custom_roles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_hidden_exercises: {
        Row: {
          created_at: string
          exercise_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_id: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          exercise_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_hidden_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_hidden_exercises_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_invites: {
        Row: {
          code: string
          created_at: string
          expires_at: string | null
          id: string
          max_uses: number | null
          membership_plan_id: string | null
          requires_approval: boolean
          role: Database["public"]["Enums"]["tenant_role"]
          tenant_id: string
          updated_at: string
          uses: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          membership_plan_id?: string | null
          requires_approval?: boolean
          role?: Database["public"]["Enums"]["tenant_role"]
          tenant_id: string
          updated_at?: string
          uses?: number
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          membership_plan_id?: string | null
          requires_approval?: boolean
          role?: Database["public"]["Enums"]["tenant_role"]
          tenant_id?: string
          updated_at?: string
          uses?: number
        }
        Relationships: [
          {
            foreignKeyName: "tenant_invites_membership_plan_id_fkey"
            columns: ["membership_plan_id"]
            isOneToOne: false
            referencedRelation: "membership_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_invites_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_join_requests: {
        Row: {
          created_at: string
          id: string
          invite_id: string | null
          role: Database["public"]["Enums"]["tenant_role"]
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          invite_id?: string | null
          role?: Database["public"]["Enums"]["tenant_role"]
          status?: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invite_id?: string | null
          role?: Database["public"]["Enums"]["tenant_role"]
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_join_requests_invite_id_fkey"
            columns: ["invite_id"]
            isOneToOne: false
            referencedRelation: "tenant_invites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_join_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_levels: {
        Row: {
          created_at: string
          id: string
          name: string
          position: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          position?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          position?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_levels_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_members: {
        Row: {
          created_at: string
          custom_role_id: string | null
          id: string
          role: Database["public"]["Enums"]["tenant_role"]
          status: string
          status_note: string | null
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_role_id?: string | null
          id?: string
          role?: Database["public"]["Enums"]["tenant_role"]
          status?: string
          status_note?: string | null
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          custom_role_id?: string | null
          id?: string
          role?: Database["public"]["Enums"]["tenant_role"]
          status?: string
          status_note?: string | null
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_members_custom_role_id_fkey"
            columns: ["custom_role_id"]
            isOneToOne: false
            referencedRelation: "tenant_custom_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_members_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_settings: {
        Row: {
          coach_permissions: string[] | null
          created_at: string
          default_cancel_hours: number
          default_min_attendees: number
          facilities_enabled: boolean
          logo_url: string | null
          photo_finish_enabled: boolean
          plan_prices_visible: boolean
          rounding_kg: number
          tenant_id: string
          theme_preset: string
          updated_at: string
          week_starts_on: number
        }
        ComputedFields: never
        Insert: {
          coach_permissions?: string[] | null
          created_at?: string
          default_cancel_hours?: number
          default_min_attendees?: number
          facilities_enabled?: boolean
          logo_url?: string | null
          photo_finish_enabled?: boolean
          plan_prices_visible?: boolean
          rounding_kg?: number
          tenant_id: string
          theme_preset?: string
          updated_at?: string
          week_starts_on?: number
        }
        Update: {
          coach_permissions?: string[] | null
          created_at?: string
          default_cancel_hours?: number
          default_min_attendees?: number
          facilities_enabled?: boolean
          logo_url?: string | null
          photo_finish_enabled?: boolean
          plan_prices_visible?: boolean
          rounding_kg?: number
          tenant_id?: string
          theme_preset?: string
          updated_at?: string
          week_starts_on?: number
        }
        Relationships: [
          {
            foreignKeyName: "tenant_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_subscriptions: {
        Row: {
          billing: string
          created_at: string
          discount_pct: number
          discount_until: string | null
          owner_id: string
          plan_id: string
          promo_code_id: string | null
          status: string
          tenant_id: string
          trial_ends_on: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing?: string
          created_at?: string
          discount_pct?: number
          discount_until?: string | null
          owner_id: string
          plan_id: string
          promo_code_id?: string | null
          status?: string
          tenant_id: string
          trial_ends_on?: string
          updated_at?: string
        }
        Update: {
          billing?: string
          created_at?: string
          discount_pct?: number
          discount_until?: string | null
          owner_id?: string
          plan_id?: string
          promo_code_id?: string | null
          status?: string
          tenant_id?: string
          trial_ends_on?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "saas_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_subscriptions_promo_code_id_fkey"
            columns: ["promo_code_id"]
            isOneToOne: false
            referencedRelation: "promo_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          city: string | null
          created_at: string
          id: string
          name: string
          slug: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          id?: string
          name: string
          slug: string
          status?: string
          updated_at?: string
        }
        Update: {
          city?: string | null
          created_at?: string
          id?: string
          name?: string
          slug?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_activity: {
        Row: {
          bucket: string
          created_at: string
          id: string
          last_seen_at: string
          opens: number
          tenant_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          id?: string
          last_seen_at?: string
          opens?: number
          tenant_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          bucket?: string
          created_at?: string
          id?: string
          last_seen_at?: string
          opens?: number
          tenant_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_activity_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_activity_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_exercise_levels: {
        Row: {
          created_at: string
          exercise_id: string
          id: string
          level_name: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_id: string
          id?: string
          level_name: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          exercise_id?: string
          id?: string
          level_name?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_exercise_levels_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_exercise_levels_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_logins: {
        Row: {
          created_at: string
          session_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          session_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          session_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_logins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_memberships: {
        Row: {
          created_at: string
          ends_on: string | null
          id: string
          plan_id: string
          starts_on: string
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_on?: string | null
          id?: string
          plan_id: string
          starts_on?: string
          status?: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          ends_on?: string | null
          id?: string
          plan_id?: string
          starts_on?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_memberships_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "membership_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_memberships_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      wod_item_levels: {
        Row: {
          created_at: string
          id: string
          level_id: string
          load_kg: number | null
          notes: string | null
          percent_rm: number | null
          reps: string | null
          tenant_id: string
          updated_at: string
          wod_item_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          level_id: string
          load_kg?: number | null
          notes?: string | null
          percent_rm?: number | null
          reps?: string | null
          tenant_id: string
          updated_at?: string
          wod_item_id: string
        }
        Update: {
          created_at?: string
          id?: string
          level_id?: string
          load_kg?: number | null
          notes?: string | null
          percent_rm?: number | null
          reps?: string | null
          tenant_id?: string
          updated_at?: string
          wod_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wod_item_levels_level_id_fkey"
            columns: ["level_id"]
            isOneToOne: false
            referencedRelation: "tenant_levels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wod_item_levels_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wod_item_levels_wod_item_id_fkey"
            columns: ["wod_item_id"]
            isOneToOne: false
            referencedRelation: "wod_items"
            referencedColumns: ["id"]
          },
        ]
      }
      wod_items: {
        Row: {
          alternative_to: string | null
          alternatives: string | null
          block: string
          class_id: string
          created_at: string
          exercise_id: string | null
          group_key: string | null
          id: string
          label: string | null
          notes: string | null
          percent_rm: number | null
          position: number
          reps: string | null
          sets: number | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alternative_to?: string | null
          alternatives?: string | null
          block?: string
          class_id: string
          created_at?: string
          exercise_id?: string | null
          group_key?: string | null
          id?: string
          label?: string | null
          notes?: string | null
          percent_rm?: number | null
          position?: number
          reps?: string | null
          sets?: number | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          alternative_to?: string | null
          alternatives?: string | null
          block?: string
          class_id?: string
          created_at?: string
          exercise_id?: string | null
          group_key?: string | null
          id?: string
          label?: string | null
          notes?: string | null
          percent_rm?: number | null
          position?: number
          reps?: string | null
          sets?: number | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wod_items_alternative_to_fkey"
            columns: ["alternative_to"]
            isOneToOne: false
            referencedRelation: "wod_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wod_items_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wod_items_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wod_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _gen_week: {
        Args: { _tenant: string; _week_start: string }
        Returns: number
      }
      activity_answers: {
        Args: { _activity: string }
        Returns: {
          answer: string
          full_name: string
          gym: string
        }[]
      }
      activity_attendees: {
        Args: { _activity: string; _tenant: string }
        Returns: {
          answer: string
          avatar_url: string
          full_name: string
          looking_for_partner: boolean
          note: string
          user_id: string
        }[]
      }
      activity_catalog: {
        Args: Record<PropertyKey, never>
        Returns: {
          mode: string
          name: string
        }[]
      }
      activity_manager_options: {
        Args: { _activity: string }
        Returns: {
          full_name: string
          is_manager: boolean
          user_id: string
        }[]
      }
      activity_managers: {
        Args: { _event: string }
        Returns: {
          activity_id: string
          avatar_url: string
          full_name: string
        }[]
      }
      add_class_attendee: {
        Args: { _class: string; _user: string }
        Returns: string
      }
      add_class_guest: {
        Args: { _class: string; _name: string; _note: string }
        Returns: string
      }
      announcement_until: { Args: { _until: string }; Returns: string }
      assign_invite_membership: {
        Args: { _invite: string; _user: string }
        Returns: undefined
      }
      book_class: { Args: { _class: string; _intent: string }; Returns: string }
      box_branding: {
        Args: { _code: string }
        Returns: {
          logo_url: string
          name: string
          theme_preset: string
        }[]
      }
      box_coaches: {
        Args: { _tenant: string }
        Returns: {
          avatar_url: string
          full_name: string
          user_id: string
        }[]
      }
      can_admin_activity_id: { Args: { _activity: string }; Returns: boolean }
      can_admin_event_activity: {
        Args: { _event: string; _tenant: string }
        Returns: boolean
      }
      can_edit_event_activity: { Args: { _activity: string }; Returns: boolean }
      can_manage_announcements: { Args: { _tenant: string }; Returns: boolean }
      can_manage_class: {
        Args: { _action: string; _class: string }
        Returns: boolean
      }
      can_manage_item_levels: { Args: { _item: string }; Returns: boolean }
      can_read_health_notes: { Args: { _user: string }; Returns: boolean }
      can_read_pending_join_profile: {
        Args: { _user: string }
        Returns: boolean
      }
      can_see_event_activity: {
        Args: { _event: string; _tenant: string }
        Returns: boolean
      }
      cancel_underfilled_classes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      change_facility_reservation: {
        Args: { _reservation: string; _status: string }
        Returns: undefined
      }
      check_promo_code: {
        Args: { _code: string }
        Returns: {
          code: string
          discount_pct: number
          duration_months: number
          plan_id: string
        }[]
      }
      claim_notifications: {
        Args: { _limit: number }
        Returns: {
          body: string
          claimed_at: string | null
          created_at: string
          dedupe_key: string
          id: string
          kind: string
          read_at: string | null
          sent_at: string | null
          tenant_id: string | null
          title: string
          updated_at: string
          url: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "notifications"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_user_notifications: {
        Args: { _limit: number; _user: string }
        Returns: {
          body: string
          claimed_at: string | null
          created_at: string
          dedupe_key: string
          id: string
          kind: string
          read_at: string | null
          sent_at: string | null
          tenant_id: string | null
          title: string
          updated_at: string
          url: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "notifications"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      class_attendance: {
        Args: { _from: string; _tenant: string; _to: string }
        Returns: {
          class_id: string
          going: number
          maybe: number
          not_going: number
          waitlist: number
        }[]
      }
      class_attendees: {
        Args: { _class: string }
        Returns: {
          attended: boolean
          avatar_url: string
          full_name: string
          intent: string
          status: string
          user_id: string
        }[]
      }
      class_booked_spots: {
        Args: { _class: string; _except_user?: string }
        Returns: number
      }
      class_guests_list: {
        Args: { _class: string }
        Returns: {
          attended: boolean
          created_at: string
          full_name: string
          id: string
          note: string
          status: string
        }[]
      }
      coach_stats: {
        Args: { _from: string; _tenant: string; _to: string }
        Returns: {
          attendees: number
          capacity: number
          done: number
          pending: number
        }[]
      }
      create_gym_with_activities: {
        Args: {
          _activities: string[]
          _billing: string
          _cancel_hours: number
          _city: string
          _code: string
          _facilities: boolean
          _logo: string
          _min_attendees: number
          _name: string
          _plan: string
          _promo?: string
          _requires_approval: boolean
          _rounding: number
          _theme: string
        }
        Returns: string
      }
      create_gym_with_plan: {
        Args: {
          _billing: string
          _cancel_hours: number
          _city: string
          _code: string
          _facilities: boolean
          _logo: string
          _min_attendees: number
          _name: string
          _plan: string
          _promo?: string
          _requires_approval: boolean
          _rounding: number
          _theme: string
        }
        Returns: string
      }
      create_tenant: {
        Args: {
          _city: string
          _code: string
          _name: string
          _requires_approval?: boolean
          _slug: string
        }
        Returns: string
      }
      delete_class_phase: {
        Args: { _class: string; _key: string }
        Returns: undefined
      }
      enqueue_class_done_notices: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_due_notifications: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_notification: {
        Args: {
          _body: string
          _key: string
          _kind: string
          _tenant: string
          _title: string
          _url: string
          _user: string
        }
        Returns: undefined
      }
      event_activity_info: {
        Args: { _event: string }
        Returns: {
          activity_id: string
          can_admin: boolean
          can_edit: boolean
          going: number
        }[]
      }
      event_activity_rights: {
        Args: { _event: string; _tenant: string }
        Returns: {
          gym: boolean
          official: boolean
        }[]
      }
      event_attendees: {
        Args: { _event: string; _tenant: string }
        Returns: {
          avatar_url: string
          category: string
          full_name: string
          intent: string
          looking_for_partner: boolean
          note: string
          user_id: string
        }[]
      }
      event_going_count: { Args: { _event: string }; Returns: number }
      event_gym_activities: {
        Args: { _event: string }
        Returns: {
          ends_at: string
          gym: string
          starts_at: string
          title: string
        }[]
      }
      event_notice_recipients: {
        Args: { _scope: string; _tenant: string }
        Returns: string[]
      }
      facility_availability: {
        Args: { _facility: string; _from: string; _to: string }
        Returns: {
          ends_at: string
          starts_at: string
          status: string
        }[]
      }
      generate_week_classes: {
        Args: { _tenant: string; _week_start: string }
        Returns: number
      }
      gym_metrics: { Args: { _month?: string; _tenant: string }; Returns: Json }
      has_box_content_access: { Args: { _tenant: string }; Returns: boolean }
      has_tenant_permission: {
        Args: { _perm: string; _tenant: string; _uid: string }
        Returns: boolean
      }
      has_tenant_role: {
        Args: {
          _roles: Database["public"]["Enums"]["tenant_role"][]
          _tenant: string
          _uid: string
        }
        Returns: boolean
      }
      is_event_owner: { Args: { _event: string }; Returns: boolean }
      is_member_suspended: {
        Args: { _tenant: string; _uid: string }
        Returns: boolean
      }
      is_platform_admin: { Args: { _uid: string }; Returns: boolean }
      is_platform_staff: { Args: { _uid: string }; Returns: boolean }
      is_tenant_member: {
        Args: { _tenant: string; _uid: string }
        Returns: boolean
      }
      join_tenant_with_code: { Args: { _code: string }; Returns: string }
      leave_class: { Args: { _class: string }; Returns: undefined }
      mark_notifications_read: { Args: { _ids?: string[] }; Returns: number }
      my_trial_usage: {
        Args: { _tenant: string }
        Returns: {
          class_ids: string[]
          used: number
        }[]
      }
      notify_class: {
        Args: { _class: string; _message: string }
        Returns: number
      }
      notify_wod: { Args: { _at: string; _class: string }; Returns: number }
      organizer_events: {
        Args: Record<PropertyKey, never>
        Returns: {
          can_manage: boolean
          ends_at: string
          id: string
          origin: string
          scope: string
          starts_at: string
          status: string
          title: string
        }[]
      }
      ownership_review_queue: {
        Args: Record<PropertyKey, never>
        Returns: {
          applicant: string
          created_at: string
          event_title: string
          evidence: string
          evidence_url: string
          gym: string
          id: string
        }[]
      }
      platform_delete_user: { Args: { _user: string }; Returns: undefined }
      platform_event_inbox: {
        Args: Record<PropertyKey, never>
        Returns: {
          claims: number
          proposals: number
          review: number
        }[]
      }
      platform_list_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          full_name: string
          gyms: Json
          id: string
          last_sign_in_at: string
        }[]
      }
      platform_metrics: {
        Args: { _days?: number; _tenant?: string }
        Returns: Json
      }
      platform_ops_now: { Args: Record<PropertyKey, never>; Returns: Json }
      promote_waitlist: { Args: { _class: string }; Returns: undefined }
      remove_class_guest: { Args: { _id: string }; Returns: undefined }
      request_event_ownership: {
        Args: {
          _event: string
          _evidence: string
          _tenant: string
          _url: string
        }
        Returns: string
      }
      request_facility: {
        Args: { _facility: string; _start: string }
        Returns: string
      }
      review_event_ownership: {
        Args: { _approve: boolean; _claim: string; _note?: string }
        Returns: undefined
      }
      review_event_proposal: {
        Args: {
          _approve: boolean
          _description?: string
          _ends?: string
          _format?: string
          _kind?: string
          _location?: string
          _note?: string
          _notify?: boolean
          _proposal: string
          _starts?: string
          _title?: string
          _url?: string
        }
        Returns: string
      }
      review_join_request: {
        Args: { _approve: boolean; _id: string }
        Returns: undefined
      }
      save_owned_external_event: {
        Args: {
          _description: string
          _end: string
          _event: string
          _location: string
          _start: string
          _title: string
          _url: string
        }
        Returns: undefined
      }
      save_push_subscription: {
        Args: { _auth: string; _endpoint: string; _p256dh: string }
        Returns: undefined
      }
      send_announcement: {
        Args: {
          _body: string
          _tenant: string
          _title: string
          _until?: string
        }
        Returns: Json
      }
      set_announcement_visibility: {
        Args: { _hidden: boolean; _id: string; _until?: string }
        Returns: undefined
      }
      submit_app_feedback: {
        Args: {
          _app_version?: string
          _body: string
          _kind: string
          _tenant_id?: string
          _title: string
        }
        Returns: string
      }
      submit_event_proposal: {
        Args: {
          _contact_email: string
          _contact_name: string
          _contact_phone: string
          _description: string
          _ends: string
          _format: string
          _kind: string
          _location: string
          _organization: string
          _starts: string
          _title: string
          _url: string
        }
        Returns: string
      }
      touch_activity: {
        Args: { _open?: boolean; _tenant?: string }
        Returns: undefined
      }
    }
    Enums: {
      platform_role: "super_admin" | "developer"
      roadmap_status: "pending" | "in_progress" | "done"
      tenant_role: "athlete" | "coach" | "admin"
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
      platform_role: ["super_admin", "developer"],
      roadmap_status: ["pending", "in_progress", "done"],
      tenant_role: ["athlete", "coach", "admin"],
    },
  },
} as const

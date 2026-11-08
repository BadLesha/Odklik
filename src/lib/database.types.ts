
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "absences": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"location_id": string,"reason": string,"shift_id": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"location_id": string,"reason"?: string,"shift_id": string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"location_id"?: string,"reason"?: string,"shift_id"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "absences_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "absences_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "absences_shift_id_fkey"
      columns: ["shift_id"]
isOneToOne: false
      referencedRelation: "shifts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "absences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"details": NonNullable<Json>,"entity": string,"entity_id": string | null,"id": number,"location_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"entity": string,"entity_id"?: string | null,"id"?: never,"location_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"entity"?: string,"entity_id"?: string | null,"id"?: never,"location_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_log_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    }
                  ]
                },"checklists": {
                  Row: {
                    "active": boolean,"created_at": string,"day_part": Database["public"]['Enums']["day_part"],"id": string,"location_id": string,"name": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"day_part"?: Database["public"]['Enums']["day_part"],"id"?: string,"location_id": string,"name": string,"sort"?: number
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"day_part"?: Database["public"]['Enums']["day_part"],"id"?: string,"location_id"?: string,"name"?: string,"sort"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "checklists_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    }
                  ]
                },"handovers": {
                  Row: {
                    "accept_note": string | null,"accepted_at": string | null,"accepted_by": string | null,"client_request_id": string | null,"closing_summary": NonNullable<Json>,"created_at": string,"from_user_id": string | null,"id": string,"important": boolean,"location_id": string,"message": string,"open_tasks": NonNullable<Json>,"shift_id": string | null,"to_user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accept_note"?: string | null,"accepted_at"?: string | null,"accepted_by"?: string | null,"client_request_id"?: string | null,"closing_summary"?: NonNullable<Json>,"created_at"?: string,"from_user_id"?: string | null,"id"?: string,"important"?: boolean,"location_id": string,"message"?: string,"open_tasks"?: NonNullable<Json>,"shift_id"?: string | null,"to_user_id"?: string | null
                  }
                  Update: {
                    "accept_note"?: string | null,"accepted_at"?: string | null,"accepted_by"?: string | null,"client_request_id"?: string | null,"closing_summary"?: NonNullable<Json>,"created_at"?: string,"from_user_id"?: string | null,"id"?: string,"important"?: boolean,"location_id"?: string,"message"?: string,"open_tasks"?: NonNullable<Json>,"shift_id"?: string | null,"to_user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "handovers_accepted_by_fkey"
      columns: ["accepted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "handovers_from_user_id_fkey"
      columns: ["from_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "handovers_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "handovers_shift_id_fkey"
      columns: ["shift_id"]
isOneToOne: false
      referencedRelation: "shifts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "handovers_to_user_id_fkey"
      columns: ["to_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"created_at": string,"created_by": string | null,"expires_at": string,"id": string,"label": string,"location_id": string,"position_id": string | null,"revoked_at": string | null,"role": Database["public"]['Enums']["member_role"],"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"id"?: string,"label"?: string,"location_id": string,"position_id"?: string | null,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"token_hash": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"id"?: string,"label"?: string,"location_id"?: string,"position_id"?: string | null,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_accepted_by_fkey"
      columns: ["accepted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_location_id_position_id_fkey"
      columns: ["location_id","position_id"]
isOneToOne: false
      referencedRelation: "positions"
      referencedColumns: ["location_id","id"]
    }
                  ]
                },"issue_events": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"from_status": Database["public"]['Enums']["issue_status"] | null,"id": number,"issue_id": string,"location_id": string,"note": string | null,"to_status": Database["public"]['Enums']["issue_status"] | null,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"from_status"?: Database["public"]['Enums']["issue_status"] | null,"id"?: never,"issue_id": string,"location_id": string,"note"?: string | null,"to_status"?: Database["public"]['Enums']["issue_status"] | null,"type": string
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"from_status"?: Database["public"]['Enums']["issue_status"] | null,"id"?: never,"issue_id"?: string,"location_id"?: string,"note"?: string | null,"to_status"?: Database["public"]['Enums']["issue_status"] | null,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "issue_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issue_events_issue_id_fkey"
      columns: ["issue_id"]
isOneToOne: false
      referencedRelation: "issues"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issue_events_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    }
                  ]
                },"issues": {
                  Row: {
                    "assigned_to": string | null,"category": string,"client_request_id": string | null,"created_at": string,"description": string,"id": string,"location_id": string,"photo_path": string | null,"priority": Database["public"]['Enums']["task_priority"],"reported_by": string | null,"resolved_at": string | null,"resolved_by": string | null,"status": Database["public"]['Enums']["issue_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"category"?: string,"client_request_id"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"location_id": string,"photo_path"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"reported_by"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"status"?: Database["public"]['Enums']["issue_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "assigned_to"?: string | null,"category"?: string,"client_request_id"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"location_id"?: string,"photo_path"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"reported_by"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"status"?: Database["public"]['Enums']["issue_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "issues_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issues_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issues_reported_by_fkey"
      columns: ["reported_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issues_resolved_by_fkey"
      columns: ["resolved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"locations": {
                  Row: {
                    "closing_time": string | null,"created_at": string,"created_by": string | null,"id": string,"kind": string,"name": string,"opening_time": string | null,"timezone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closing_time"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"name": string,"opening_time"?: string | null,"timezone"?: string
                  }
                  Update: {
                    "closing_time"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"name"?: string,"opening_time"?: string | null,"timezone"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "locations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"log_entries": {
                  Row: {
                    "client_request_id": string | null,"comment": string,"created_at": string,"form_id": string,"id": string,"location_id": string,"out_of_range": boolean,"recorded_at": string,"recorded_by": string | null,"values": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "client_request_id"?: string | null,"comment"?: string,"created_at"?: string,"form_id": string,"id"?: string,"location_id": string,"out_of_range"?: boolean,"recorded_at"?: string,"recorded_by"?: string | null,"values": NonNullable<Json>
                  }
                  Update: {
                    "client_request_id"?: string | null,"comment"?: string,"created_at"?: string,"form_id"?: string,"id"?: string,"location_id"?: string,"out_of_range"?: boolean,"recorded_at"?: string,"recorded_by"?: string | null,"values"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "log_entries_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "log_entries_location_id_form_id_fkey"
      columns: ["location_id","form_id"]
isOneToOne: false
      referencedRelation: "log_forms"
      referencedColumns: ["location_id","id"]
    },{
      foreignKeyName: "log_entries_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"log_forms": {
                  Row: {
                    "active": boolean,"created_at": string,"created_by": string | null,"description": string,"fields": NonNullable<Json>,"id": string,"location_id": string,"name": string,"verified": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"created_by"?: string | null,"description"?: string,"fields"?: NonNullable<Json>,"id"?: string,"location_id": string,"name": string,"verified"?: boolean
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"created_by"?: string | null,"description"?: string,"fields"?: NonNullable<Json>,"id"?: string,"location_id"?: string,"name"?: string,"verified"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "log_forms_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "log_forms_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "active": boolean,"created_at": string,"id": string,"location_id": string,"mentor_id": string | null,"position_id": string | null,"role": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"location_id": string,"mentor_id"?: string | null,"position_id"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"location_id"?: string,"mentor_id"?: string | null,"position_id"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_location_id_position_id_fkey"
      columns: ["location_id","position_id"]
isOneToOne: false
      referencedRelation: "positions"
      referencedColumns: ["location_id","id"]
    },{
      foreignKeyName: "memberships_mentor_id_fkey"
      columns: ["mentor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"created_at": string,"dedup_key": string | null,"entity_id": string | null,"id": string,"link": string | null,"location_id": string,"read_at": string | null,"title": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"dedup_key"?: string | null,"entity_id"?: string | null,"id"?: string,"link"?: string | null,"location_id": string,"read_at"?: string | null,"title": string,"type": string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"dedup_key"?: string | null,"entity_id"?: string | null,"id"?: string,"link"?: string | null,"location_id"?: string,"read_at"?: string | null,"title"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"positions": {
                  Row: {
                    "created_at": string,"description": string,"id": string,"location_id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"id"?: string,"location_id": string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"id"?: string,"location_id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "positions_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"full_name": string,"id": string,"locale": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_name"?: string,"id": string,"locale"?: string
                  }
                  Update: {
                    "created_at"?: string,"full_name"?: string,"id"?: string,"locale"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"p256dh": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"p256dh": string,"user_id": string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"p256dh"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"setup_proposals": {
                  Row: {
                    "applied_at": string | null,"created_at": string,"created_by": string | null,"id": string,"input": string,"location_id": string,"payload": NonNullable<Json>,"source": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"input"?: string,"location_id": string,"payload": NonNullable<Json>,"source": string,"status"?: string
                  }
                  Update: {
                    "applied_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"input"?: string,"location_id"?: string,"payload"?: NonNullable<Json>,"source"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "setup_proposals_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "setup_proposals_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    }
                  ]
                },"shift_members": {
                  Row: {
                    "location_id": string,"shift_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "location_id": string,"shift_id": string,"user_id": string
                  }
                  Update: {
                    "location_id"?: string,"shift_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shift_members_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shift_members_shift_id_fkey"
      columns: ["shift_id"]
isOneToOne: false
      referencedRelation: "shifts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shift_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"shift_offer_responses": {
                  Row: {
                    "created_at": string,"location_id": string,"offer_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"location_id": string,"offer_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"location_id"?: string,"offer_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shift_offer_responses_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shift_offer_responses_offer_id_fkey"
      columns: ["offer_id"]
isOneToOne: false
      referencedRelation: "shift_offers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shift_offer_responses_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"shift_offers": {
                  Row: {
                    "absence_id": string | null,"created_at": string,"created_by": string | null,"filled_at": string | null,"filled_by": string | null,"id": string,"location_id": string,"note": string,"shift_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "absence_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"filled_at"?: string | null,"filled_by"?: string | null,"id"?: string,"location_id": string,"note"?: string,"shift_id": string,"status"?: string
                  }
                  Update: {
                    "absence_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"filled_at"?: string | null,"filled_by"?: string | null,"id"?: string,"location_id"?: string,"note"?: string,"shift_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shift_offers_absence_id_fkey"
      columns: ["absence_id"]
isOneToOne: false
      referencedRelation: "absences"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shift_offers_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shift_offers_filled_by_fkey"
      columns: ["filled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shift_offers_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shift_offers_shift_id_fkey"
      columns: ["shift_id"]
isOneToOne: false
      referencedRelation: "shifts"
      referencedColumns: ["id"]
    }
                  ]
                },"shifts": {
                  Row: {
                    "created_at": string,"created_by": string | null,"ended_at": string | null,"ended_by": string | null,"ends_at": string,"id": string,"location_id": string,"name": string,"responsible_id": string | null,"started_at": string | null,"started_by": string | null,"starts_at": string,"status": Database["public"]['Enums']["shift_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"ended_at"?: string | null,"ended_by"?: string | null,"ends_at": string,"id"?: string,"location_id": string,"name"?: string,"responsible_id"?: string | null,"started_at"?: string | null,"started_by"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["shift_status"]
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"ended_at"?: string | null,"ended_by"?: string | null,"ends_at"?: string,"id"?: string,"location_id"?: string,"name"?: string,"responsible_id"?: string | null,"started_at"?: string | null,"started_by"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["shift_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "shifts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shifts_ended_by_fkey"
      columns: ["ended_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shifts_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shifts_responsible_id_fkey"
      columns: ["responsible_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shifts_started_by_fkey"
      columns: ["started_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"task_comments": {
                  Row: {
                    "author_id": string | null,"body": string,"client_request_id": string | null,"created_at": string,"id": string,"location_id": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"client_request_id"?: string | null,"created_at"?: string,"id"?: string,"location_id": string,"task_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"client_request_id"?: string | null,"created_at"?: string,"id"?: string,"location_id"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_comments_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_comments_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_events": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"id": number,"location_id": string,"note": string | null,"task_id": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"id"?: never,"location_id": string,"note"?: string | null,"task_id": string,"type": string
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"id"?: never,"location_id"?: string,"note"?: string | null,"task_id"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_events_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_events_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_templates": {
                  Row: {
                    "active": boolean,"assign_position_id": string | null,"assign_role": Database["public"]['Enums']["member_role"] | null,"assign_user_id": string | null,"checklist_id": string | null,"created_at": string,"created_by": string | null,"description": string,"due_time": string | null,"id": string,"location_id": string,"priority": Database["public"]['Enums']["task_priority"],"recurrence": string,"requires_approval": boolean,"requires_photo": boolean,"sort": number,"title": string,"updated_at": string,"weekdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"assign_position_id"?: string | null,"assign_role"?: Database["public"]['Enums']["member_role"] | null,"assign_user_id"?: string | null,"checklist_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"due_time"?: string | null,"id"?: string,"location_id": string,"priority"?: Database["public"]['Enums']["task_priority"],"recurrence"?: string,"requires_approval"?: boolean,"requires_photo"?: boolean,"sort"?: number,"title": string,"updated_at"?: string,"weekdays"?: (number)[]
                  }
                  Update: {
                    "active"?: boolean,"assign_position_id"?: string | null,"assign_role"?: Database["public"]['Enums']["member_role"] | null,"assign_user_id"?: string | null,"checklist_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"due_time"?: string | null,"id"?: string,"location_id"?: string,"priority"?: Database["public"]['Enums']["task_priority"],"recurrence"?: string,"requires_approval"?: boolean,"requires_photo"?: boolean,"sort"?: number,"title"?: string,"updated_at"?: string,"weekdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_templates_assign_user_id_fkey"
      columns: ["assign_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_templates_location_id_assign_position_id_fkey"
      columns: ["location_id","assign_position_id"]
isOneToOne: false
      referencedRelation: "positions"
      referencedColumns: ["location_id","id"]
    },{
      foreignKeyName: "task_templates_location_id_checklist_id_fkey"
      columns: ["location_id","checklist_id"]
isOneToOne: false
      referencedRelation: "checklists"
      referencedColumns: ["location_id","id"]
    },{
      foreignKeyName: "task_templates_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"assign_position_id": string | null,"assign_role": Database["public"]['Enums']["member_role"] | null,"assign_user_id": string | null,"checklist_id": string | null,"client_request_id": string | null,"completed_at": string | null,"completed_by": string | null,"completion_note": string | null,"created_at": string,"created_by": string | null,"description": string,"due_at": string | null,"id": string,"location_id": string,"photo_path": string | null,"priority": Database["public"]['Enums']["task_priority"],"rejection_note": string | null,"requires_approval": boolean,"requires_photo": boolean,"started_at": string | null,"started_by": string | null,"status": Database["public"]['Enums']["task_status"],"task_date": string,"template_id": string | null,"title": string,"updated_at": string,"version": number,"can_work_on": boolean | null,"task_assignees": string | null
                  }
                  ComputedFields: "can_work_on" | "task_assignees"
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"assign_position_id"?: string | null,"assign_role"?: Database["public"]['Enums']["member_role"] | null,"assign_user_id"?: string | null,"checklist_id"?: string | null,"client_request_id"?: string | null,"completed_at"?: string | null,"completed_by"?: string | null,"completion_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"due_at"?: string | null,"id"?: string,"location_id": string,"photo_path"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"rejection_note"?: string | null,"requires_approval"?: boolean,"requires_photo"?: boolean,"started_at"?: string | null,"started_by"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"task_date": string,"template_id"?: string | null,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"assign_position_id"?: string | null,"assign_role"?: Database["public"]['Enums']["member_role"] | null,"assign_user_id"?: string | null,"checklist_id"?: string | null,"client_request_id"?: string | null,"completed_at"?: string | null,"completed_by"?: string | null,"completion_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"due_at"?: string | null,"id"?: string,"location_id"?: string,"photo_path"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"rejection_note"?: string | null,"requires_approval"?: boolean,"requires_photo"?: boolean,"started_at"?: string | null,"started_by"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"task_date"?: string,"template_id"?: string | null,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_assign_user_id_fkey"
      columns: ["assign_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_completed_by_fkey"
      columns: ["completed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_location_id_assign_position_id_fkey"
      columns: ["location_id","assign_position_id"]
isOneToOne: false
      referencedRelation: "positions"
      referencedColumns: ["location_id","id"]
    },{
      foreignKeyName: "tasks_location_id_checklist_id_fkey"
      columns: ["location_id","checklist_id"]
isOneToOne: false
      referencedRelation: "checklists"
      referencedColumns: ["location_id","id"]
    },{
      foreignKeyName: "tasks_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_started_by_fkey"
      columns: ["started_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "task_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"training_modules": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string,"id": string,"location_id": string,"position_id": string | null,"sort": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"location_id": string,"position_id"?: string | null,"sort"?: number,"title": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"location_id"?: string,"position_id"?: string | null,"sort"?: number,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_modules_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_modules_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_modules_location_id_position_id_fkey"
      columns: ["location_id","position_id"]
isOneToOne: false
      referencedRelation: "positions"
      referencedColumns: ["location_id","id"]
    }
                  ]
                },"training_progress": {
                  Row: {
                    "completed_at": string,"location_id": string,"step_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string,"location_id": string,"step_id": string,"user_id": string
                  }
                  Update: {
                    "completed_at"?: string,"location_id"?: string,"step_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_progress_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_progress_step_id_fkey"
      columns: ["step_id"]
isOneToOne: false
      referencedRelation: "training_steps"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_progress_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"training_steps": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"image_path": string | null,"location_id": string,"module_id": string,"sort": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"id"?: string,"image_path"?: string | null,"location_id": string,"module_id": string,"sort"?: number,"title": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"image_path"?: string | null,"location_id"?: string,"module_id"?: string,"sort"?: number,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_steps_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_steps_location_id_module_id_fkey"
      columns: ["location_id","module_id"]
isOneToOne: false
      referencedRelation: "training_modules"
      referencedColumns: ["location_id","id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_handover":
{ Args: { "p_handover": string,"p_note"?: string,"p_start_shift"?: boolean }; Returns: {
              "accept_note": string | null,
"accepted_at": string | null,
"accepted_by": string | null,
"client_request_id": string | null,
"closing_summary": NonNullable<Json>,
"created_at": string,
"from_user_id": string | null,
"id": string,
"important": boolean,
"location_id": string,
"message": string,
"open_tasks": NonNullable<Json>,
"shift_id": string | null,
"to_user_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "handovers"
        isOneToOne: true
        isSetofReturn: false
      } },
"accept_invitation":
{ Args: { "p_token": string }; Returns: string
                           },
"add_log_entry":
{ Args: { "p_client_request_id"?: string,"p_comment"?: string,"p_form": string,"p_recorded_at"?: string,"p_values": Json }; Returns: {
              "client_request_id": string | null,
"comment": string,
"created_at": string,
"form_id": string,
"id": string,
"location_id": string,
"out_of_range": boolean,
"recorded_at": string,
"recorded_by": string | null,
"values": NonNullable<Json>
            }
                          SetofOptions: {
        from: "*"
        to: "log_entries"
        isOneToOne: true
        isSetofReturn: false
      } },
"add_task_comment":
{ Args: { "p_body": string,"p_client_request_id"?: string,"p_task": string }; Returns: {
              "author_id": string | null,
"body": string,
"client_request_id": string | null,
"created_at": string,
"id": string,
"location_id": string,
"task_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "task_comments"
        isOneToOne: true
        isSetofReturn: false
      } },
"app_error":
{ Args: { "code": string }; Returns: undefined
                           },
"apply_setup_proposal":
{ Args: { "p_payload": Json,"p_proposal": string }; Returns: Json
                           },
"assert_member_of":
{ Args: { "loc": string,"uid": string }; Returns: undefined
                           },
"audit":
{ Args: { "action": string,"details"?: Json,"entity": string,"entity_id": string,"loc": string }; Returns: undefined
                           },
"can_work_on":
{ Args: { "t": Omit<Database["public"]['Tables']["tasks"]['Row'], Database["public"]['Tables']["tasks"]['ComputedFields']> }; Returns: boolean
                           },
"cancel_offer":
{ Args: { "p_offer": string }; Returns: undefined
                           },
"complete_task":
{ Args: { "p_note"?: string,"p_photo_path"?: string,"p_task": string }; Returns: {
              "approved_at": string | null,
"approved_by": string | null,
"assign_position_id": string | null,
"assign_role": Database["public"]['Enums']["member_role"] | null,
"assign_user_id": string | null,
"checklist_id": string | null,
"client_request_id": string | null,
"completed_at": string | null,
"completed_by": string | null,
"completion_note": string | null,
"created_at": string,
"created_by": string | null,
"description": string,
"due_at": string | null,
"id": string,
"location_id": string,
"photo_path": string | null,
"priority": Database["public"]['Enums']["task_priority"],
"rejection_note": string | null,
"requires_approval": boolean,
"requires_photo": boolean,
"started_at": string | null,
"started_by": string | null,
"status": Database["public"]['Enums']["task_status"],
"task_date": string,
"template_id": string | null,
"title": string,
"updated_at": string,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "tasks"
        isOneToOne: true
        isSetofReturn: false
      } },
"confirm_replacement":
{ Args: { "p_offer": string,"p_user": string }; Returns: undefined
                           },
"create_handover":
{ Args: { "p_client_request_id"?: string,"p_important"?: boolean,"p_location": string,"p_message": string,"p_shift": string,"p_to_user"?: string }; Returns: {
              "accept_note": string | null,
"accepted_at": string | null,
"accepted_by": string | null,
"client_request_id": string | null,
"closing_summary": NonNullable<Json>,
"created_at": string,
"from_user_id": string | null,
"id": string,
"important": boolean,
"location_id": string,
"message": string,
"open_tasks": NonNullable<Json>,
"shift_id": string | null,
"to_user_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "handovers"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_invitation":
{ Args: { "p_label"?: string,"p_location": string,"p_position"?: string,"p_role"?: Database["public"]['Enums']["member_role"] }; Returns: Json
                           },
"create_issue":
{ Args: { "p_category": string,"p_client_request_id"?: string,"p_description": string,"p_location": string,"p_photo_path"?: string,"p_priority": Database["public"]['Enums']["task_priority"],"p_title": string }; Returns: {
              "assigned_to": string | null,
"category": string,
"client_request_id": string | null,
"created_at": string,
"description": string,
"id": string,
"location_id": string,
"photo_path": string | null,
"priority": Database["public"]['Enums']["task_priority"],
"reported_by": string | null,
"resolved_at": string | null,
"resolved_by": string | null,
"status": Database["public"]['Enums']["issue_status"],
"title": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "issues"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_location":
{ Args: { "p_closing"?: string,"p_kind"?: string,"p_name": string,"p_opening"?: string,"p_timezone"?: string }; Returns: {
              "closing_time": string | null,
"created_at": string,
"created_by": string | null,
"id": string,
"kind": string,
"name": string,
"opening_time": string | null,
"timezone": string
            }
                          SetofOptions: {
        from: "*"
        to: "locations"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_shift":
{ Args: { "p_ends": string,"p_location": string,"p_members"?: (string)[],"p_name": string,"p_responsible": string,"p_starts": string }; Returns: {
              "created_at": string,
"created_by": string | null,
"ended_at": string | null,
"ended_by": string | null,
"ends_at": string,
"id": string,
"location_id": string,
"name": string,
"responsible_id": string | null,
"started_at": string | null,
"started_by": string | null,
"starts_at": string,
"status": Database["public"]['Enums']["shift_status"]
            }
                          SetofOptions: {
        from: "*"
        to: "shifts"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_task":
{ Args: { "p_assign_position"?: string,"p_assign_role"?: Database["public"]['Enums']["member_role"],"p_assign_user"?: string,"p_client_request_id"?: string,"p_description"?: string,"p_due_at"?: string,"p_location": string,"p_priority"?: Database["public"]['Enums']["task_priority"],"p_requires_approval"?: boolean,"p_requires_photo"?: boolean,"p_task_date"?: string,"p_title": string }; Returns: {
              "approved_at": string | null,
"approved_by": string | null,
"assign_position_id": string | null,
"assign_role": Database["public"]['Enums']["member_role"] | null,
"assign_user_id": string | null,
"checklist_id": string | null,
"client_request_id": string | null,
"completed_at": string | null,
"completed_by": string | null,
"completion_note": string | null,
"created_at": string,
"created_by": string | null,
"description": string,
"due_at": string | null,
"id": string,
"location_id": string,
"photo_path": string | null,
"priority": Database["public"]['Enums']["task_priority"],
"rejection_note": string | null,
"requires_approval": boolean,
"requires_photo": boolean,
"started_at": string | null,
"started_by": string | null,
"status": Database["public"]['Enums']["task_status"],
"task_date": string,
"template_id": string | null,
"title": string,
"updated_at": string,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "tasks"
        isOneToOne: true
        isSetofReturn: false
      } },
"cron_daily_tasks":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"delete_location":
{ Args: { "p_confirm_name": string,"p_location": string }; Returns: undefined
                           },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"delete_shift":
{ Args: { "p_shift": string }; Returns: undefined
                           },
"delete_task":
{ Args: { "p_task": string }; Returns: undefined
                           },
"ensure_today":
{ Args: { "p_location": string }; Returns: number
                           },
"generate_tasks_for":
{ Args: { "p_date": string,"p_location": string }; Returns: number
                           },
"get_invitation":
{ Args: { "p_token": string }; Returns: Json
                           },
"has_role":
{ Args: { "loc": string,"roles": (Database["public"]['Enums']["member_role"])[] }; Returns: boolean
                           },
"is_manager":
{ Args: { "loc": string }; Returns: boolean
                           },
"is_member":
{ Args: { "loc": string }; Returns: boolean
                           },
"leave_location":
{ Args: { "p_location": string }; Returns: undefined
                           },
"location_today":
{ Args: { "loc": string }; Returns: string
                           },
"log_task_event":
{ Args: { "p_note"?: string,"p_task": Omit<Database["public"]['Tables']["tasks"]['Row'], Database["public"]['Tables']["tasks"]['ComputedFields']>,"p_type": string }; Returns: undefined
                           },
"mark_notifications_read":
{ Args: { "p_ids"?: (string)[] }; Returns: undefined
                           },
"notify":
{ Args: { "p_body": string,"p_dedup": string,"p_entity": string,"p_link": string,"p_location": string,"p_title": string,"p_type": string,"p_user": string }; Returns: undefined
                           },
"notify_roles":
{ Args: { "p_body": string,"p_dedup": string,"p_entity": string,"p_link": string,"p_location": string,"p_roles": (Database["public"]['Enums']["member_role"])[],"p_title": string,"p_type": string }; Returns: undefined
                           },
"reopen_task":
{ Args: { "p_note"?: string,"p_task": string }; Returns: {
              "approved_at": string | null,
"approved_by": string | null,
"assign_position_id": string | null,
"assign_role": Database["public"]['Enums']["member_role"] | null,
"assign_user_id": string | null,
"checklist_id": string | null,
"client_request_id": string | null,
"completed_at": string | null,
"completed_by": string | null,
"completion_note": string | null,
"created_at": string,
"created_by": string | null,
"description": string,
"due_at": string | null,
"id": string,
"location_id": string,
"photo_path": string | null,
"priority": Database["public"]['Enums']["task_priority"],
"rejection_note": string | null,
"requires_approval": boolean,
"requires_photo": boolean,
"started_at": string | null,
"started_by": string | null,
"status": Database["public"]['Enums']["task_status"],
"task_date": string,
"template_id": string | null,
"title": string,
"updated_at": string,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "tasks"
        isOneToOne: true
        isSetofReturn: false
      } },
"report_absence":
{ Args: { "p_offer"?: boolean,"p_reason": string,"p_shift": string,"p_user": string }; Returns: string
                           },
"require_auth":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"require_manager":
{ Args: { "loc": string }; Returns: undefined
                           },
"require_member":
{ Args: { "loc": string }; Returns: undefined
                           },
"require_owner":
{ Args: { "loc": string }; Returns: undefined
                           },
"respond_to_offer":
{ Args: { "p_interested"?: boolean,"p_offer": string }; Returns: undefined
                           },
"review_task":
{ Args: { "p_approve": boolean,"p_note"?: string,"p_task": string }; Returns: {
              "approved_at": string | null,
"approved_by": string | null,
"assign_position_id": string | null,
"assign_role": Database["public"]['Enums']["member_role"] | null,
"assign_user_id": string | null,
"checklist_id": string | null,
"client_request_id": string | null,
"completed_at": string | null,
"completed_by": string | null,
"completion_note": string | null,
"created_at": string,
"created_by": string | null,
"description": string,
"due_at": string | null,
"id": string,
"location_id": string,
"photo_path": string | null,
"priority": Database["public"]['Enums']["task_priority"],
"rejection_note": string | null,
"requires_approval": boolean,
"requires_photo": boolean,
"started_at": string | null,
"started_by": string | null,
"status": Database["public"]['Enums']["task_status"],
"task_date": string,
"template_id": string | null,
"title": string,
"updated_at": string,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "tasks"
        isOneToOne: true
        isSetofReturn: false
      } },
"revoke_invitation":
{ Args: { "p_invitation": string }; Returns: undefined
                           },
"scan_due_tasks":
{ Args: { "p_location"?: string }; Returns: undefined
                           },
"set_member_active":
{ Args: { "p_active": boolean,"p_membership": string }; Returns: undefined
                           },
"shares_location":
{ Args: { "other": string }; Returns: boolean
                           },
"start_shift":
{ Args: { "p_location": string,"p_name"?: string,"p_shift"?: string }; Returns: {
              "created_at": string,
"created_by": string | null,
"ended_at": string | null,
"ended_by": string | null,
"ends_at": string,
"id": string,
"location_id": string,
"name": string,
"responsible_id": string | null,
"started_at": string | null,
"started_by": string | null,
"starts_at": string,
"status": Database["public"]['Enums']["shift_status"]
            }
                          SetofOptions: {
        from: "*"
        to: "shifts"
        isOneToOne: true
        isSetofReturn: false
      } },
"start_task":
{ Args: { "p_task": string }; Returns: {
              "approved_at": string | null,
"approved_by": string | null,
"assign_position_id": string | null,
"assign_role": Database["public"]['Enums']["member_role"] | null,
"assign_user_id": string | null,
"checklist_id": string | null,
"client_request_id": string | null,
"completed_at": string | null,
"completed_by": string | null,
"completion_note": string | null,
"created_at": string,
"created_by": string | null,
"description": string,
"due_at": string | null,
"id": string,
"location_id": string,
"photo_path": string | null,
"priority": Database["public"]['Enums']["task_priority"],
"rejection_note": string | null,
"requires_approval": boolean,
"requires_photo": boolean,
"started_at": string | null,
"started_by": string | null,
"status": Database["public"]['Enums']["task_status"],
"task_date": string,
"template_id": string | null,
"title": string,
"updated_at": string,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "tasks"
        isOneToOne: true
        isSetofReturn: false
      } },
"storage_location":
{ Args: { "object_name": string }; Returns: string
                           },
"task_assignees":
{ Args: { "t": Omit<Database["public"]['Tables']["tasks"]['Row'], Database["public"]['Tables']["tasks"]['ComputedFields']> }; Returns: string[]
                           },
"update_issue":
{ Args: { "p_assigned_to": string,"p_issue": string,"p_note"?: string,"p_status": Database["public"]['Enums']["issue_status"] }; Returns: {
              "assigned_to": string | null,
"category": string,
"client_request_id": string | null,
"created_at": string,
"description": string,
"id": string,
"location_id": string,
"photo_path": string | null,
"priority": Database["public"]['Enums']["task_priority"],
"reported_by": string | null,
"resolved_at": string | null,
"resolved_by": string | null,
"status": Database["public"]['Enums']["issue_status"],
"title": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "issues"
        isOneToOne: true
        isSetofReturn: false
      } },
"update_member":
{ Args: { "p_membership": string,"p_mentor": string,"p_position": string,"p_role": Database["public"]['Enums']["member_role"] }; Returns: undefined
                           },
"update_task":
{ Args: { "p_assign_position": string,"p_assign_role": Database["public"]['Enums']["member_role"],"p_assign_user": string,"p_description": string,"p_due_at": string,"p_priority": Database["public"]['Enums']["task_priority"],"p_requires_approval": boolean,"p_requires_photo": boolean,"p_task": string,"p_title": string }; Returns: {
              "approved_at": string | null,
"approved_by": string | null,
"assign_position_id": string | null,
"assign_role": Database["public"]['Enums']["member_role"] | null,
"assign_user_id": string | null,
"checklist_id": string | null,
"client_request_id": string | null,
"completed_at": string | null,
"completed_by": string | null,
"completion_note": string | null,
"created_at": string,
"created_by": string | null,
"description": string,
"due_at": string | null,
"id": string,
"location_id": string,
"photo_path": string | null,
"priority": Database["public"]['Enums']["task_priority"],
"rejection_note": string | null,
"requires_approval": boolean,
"requires_photo": boolean,
"started_at": string | null,
"started_by": string | null,
"status": Database["public"]['Enums']["task_status"],
"task_date": string,
"template_id": string | null,
"title": string,
"updated_at": string,
"version": number
            }
                          SetofOptions: {
        from: "*"
        to: "tasks"
        isOneToOne: true
        isSetofReturn: false
      } }
          }
          Enums: {
            "day_part": "opening"|"during"|"closing"|"anytime","issue_status": "open"|"in_progress"|"resolved","member_role": "owner"|"manager"|"employee","shift_status": "planned"|"active"|"closed","task_priority": "low"|"normal"|"high","task_status": "pending"|"in_progress"|"awaiting_approval"|"done"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "day_part": ["opening", "during", "closing", "anytime"],"issue_status": ["open", "in_progress", "resolved"],"member_role": ["owner", "manager", "employee"],"shift_status": ["planned", "active", "closed"],"task_priority": ["low", "normal", "high"],"task_status": ["pending", "in_progress", "awaiting_approval", "done"]
          }
        }
} as const
